"""Notes, checklists, labels, ordering, search and preferences."""
import calendar
import json
import re
from datetime import datetime, timedelta
from flask import Blueprint, jsonify, request
from core import (COLORS, Invalid, create_note, find_note, get_db, note_values, now,
                  payload, reorder, replace_items, serialize, serialize_many, text, uid, boolean)
bp=Blueprint('notes',__name__)

def set_labels(note_id,ids):
    if not isinstance(ids,list) or len(ids)>100 or any(not isinstance(x,str) for x in ids):
        raise Invalid('Choose up to 100 labels.')
    db=get_db()
    for label_id in ids:
        if not db.execute('SELECT 1 FROM labels WHERE id=?',(label_id,)).fetchone():
            raise Invalid('Label not found.',404)
    db.execute('DELETE FROM note_labels WHERE note_id=?',(note_id,))
    db.executemany('INSERT INTO note_labels VALUES(?,?)',[(note_id,x) for x in set(ids)])

@bp.get('/api/notes')
def notes():
    db=get_db()
    query=text(request.args.get('q',''),500,'Search')
    view=request.args.get('view','notes')
    if view not in ('notes','archive','trash','reminders'):
        raise Invalid('Unknown view.')
    where=[]; args=[]
    if view=='trash' and not query:
        where.append('n.trashed_at IS NOT NULL')
    else:
        where.append('n.trashed_at IS NULL')
        if not query and request.args.get('all')!='1':
            if view=='reminders':
                where.append('n.reminder_at IS NOT NULL')
            else:
                where.append('n.archived=?'); args.append(int(view=='archive'))
    label=request.args.get('label')
    if label:
        where.append('EXISTS(SELECT 1 FROM note_labels WHERE note_id=n.id AND label_id=?)'); args.append(label)
    kind=request.args.get('type')
    if kind:
        if kind=='images':
            where.append('EXISTS(SELECT 1 FROM attachments WHERE note_id=n.id)')
        elif kind=='reminders':
            where.append('n.reminder_at IS NOT NULL')
        elif kind in ('text','checklist'):
            where.append('n.type=?'); args.append(kind)
        else:
            raise Invalid('Unknown type filter.')
    color=request.args.get('color')
    if color:
        if color not in COLORS:
            raise Invalid('Unknown color filter.')
        where.append('n.color=?'); args.append(color)
    join=''; highlights=''
    if query.strip():
        tokens=re.findall(r'[^\W_]+',query,flags=re.UNICODE)
        if not tokens:
            return jsonify(notes=[],cursor=None)
        match=' AND '.join('"'+x+'"*' for x in tokens[:30])
        join=' JOIN search ON search.note_id=n.id'
        where.append('search MATCH ?'); args.append(match)
        highlights=", snippet(search,-1,'⟦','⟧','…',24) AS highlight"
    try:
        limit=int(request.args.get('limit','200')); offset=int(request.args.get('cursor','0'))
        if not 1<=limit<=200 or offset<0 or offset>10000000:
            raise ValueError()
    except ValueError:
        raise Invalid('Invalid pagination.')
    rows=db.execute('SELECT n.*'+highlights+' FROM notes n'+join+' WHERE '+' AND '.join(where)+' ORDER BY n.pinned DESC,n.position,n.id LIMIT ? OFFSET ?',args+[limit+1,offset]).fetchall()
    return jsonify(notes=serialize_many(rows[:limit]),cursor=str(offset+limit) if len(rows)>limit else None)

@bp.post('/api/notes')
def add_note():
    db=get_db(); data=payload()
    with db:
        note_id=create_note(data)
        if 'label_ids' in data:
            set_labels(note_id,data['label_ids'])
    return jsonify(serialize(find_note(note_id))),201

@bp.get('/api/notes/<note_id>')
def get_note(note_id):
    return jsonify(serialize(find_note(note_id)))

@bp.patch('/api/notes/<note_id>')
def update_note(note_id):
    db=get_db(); row=find_note(note_id); data=payload(); values=note_values(data)
    with db:
        # Conversions also work for API clients without an explicit item/body payload.
        if values.get('type')=='checklist' and row['type']=='text' and 'items' not in data:
            replace_items(note_id,[{'text':line} for line in row['body'].splitlines()])
            values['body']=''
        if values.get('type')=='text' and row['type']=='checklist' and 'body' not in data:
            values['body']='\n'.join(x['text'] for x in db.execute('SELECT text FROM checklist_items WHERE note_id=? ORDER BY position',(note_id,)))
            db.execute('DELETE FROM checklist_items WHERE note_id=?',(note_id,))
        if 'items' in data:
            replace_items(note_id,data['items'])
        if data.get('reminder_done') is True and row['reminder_repeat'] and row['reminder_at'] and 'reminder_at' not in data:
            date=datetime.fromisoformat(row['reminder_at'])
            repeat=row['reminder_repeat']
            if repeat in ('daily','weekly'):
                date+=timedelta(days=1 if repeat=='daily' else 7)
            else:
                month=date.month+int(repeat=='monthly')
                year=date.year+int(repeat=='yearly')+(month-1)//12
                month=(month-1)%12+1
                date=date.replace(year=year,month=month,day=min(date.day,calendar.monthrange(year,month)[1]))
            values.update(reminder_at=date.isoformat(timespec='milliseconds'),reminder_done=0)
        values['updated_at']=now()
        db.execute('UPDATE notes SET '+','.join(k+'=?' for k in values)+' WHERE id=?',tuple(values.values())+(note_id,))
        if 'label_ids' in data:
            set_labels(note_id,data['label_ids'])
    return jsonify(serialize(find_note(note_id)))

@bp.delete('/api/notes/<note_id>')
def delete_note(note_id):
    row=find_note(note_id); db=get_db()
    with db:
        if request.args.get('permanent')=='1':
            if not row['trashed_at']:
                raise Invalid('Move this note to Trash first.')
            db.execute('DELETE FROM notes WHERE id=?',(note_id,))
        else:
            db.execute('UPDATE notes SET trashed_at=?,updated_at=? WHERE id=?',(now(),now(),note_id))
    return jsonify(ok=True)

@bp.post('/api/notes/<note_id>/restore')
def restore(note_id):
    find_note(note_id); db=get_db()
    with db:
        db.execute('UPDATE notes SET trashed_at=NULL,updated_at=? WHERE id=?',(now(),note_id))
    return jsonify(serialize(find_note(note_id)))

@bp.post('/api/notes/reorder')
def reorder_notes():
    data=payload(); db=get_db()
    with db:
        reorder('notes',data.get('id'),data.get('before_id'),data.get('after_id'))
    return jsonify(ok=True)

@bp.route('/api/notes/<note_id>/items',methods=['POST','PATCH','DELETE'])
@bp.route('/api/notes/<note_id>/items/<item_id>',methods=['PATCH','DELETE'])
def items(note_id,item_id=None):
    row=find_note(note_id)
    if row['type']!='checklist':
        raise Invalid('Convert this note to a checklist first.')
    data=payload(); db=get_db()
    with db:
        if request.method=='POST':
            if db.execute('SELECT count(*) FROM checklist_items WHERE note_id=?',(note_id,)).fetchone()[0]>=1000:
                raise Invalid('A checklist can contain up to 1,000 items.')
            item_id=uid()
            pos=db.execute('SELECT coalesce(max(position),-1024)+1024 FROM checklist_items WHERE note_id=?',(note_id,)).fetchone()[0]
            db.execute('INSERT INTO checklist_items VALUES(?,?,?,?,?,?)',(item_id,note_id,text(data.get('text',''),2000,'Item'),boolean(data.get('checked',False)),pos,boolean(data.get('indent',0))))
        else:
            item_id=item_id or data.get('id')
            if not db.execute('SELECT 1 FROM checklist_items WHERE id=? AND note_id=?',(item_id,note_id)).fetchone():
                raise Invalid('Item not found.',404)
            if request.method=='DELETE':
                db.execute('DELETE FROM checklist_items WHERE id=?',(item_id,))
            else:
                for key in ('text','checked','indent'):
                    if key in data:
                        value=text(data[key],2000,'Item') if key=='text' else boolean(data[key])
                        db.execute(f'UPDATE checklist_items SET {key}=? WHERE id=?',(value,item_id))
        db.execute('UPDATE notes SET updated_at=? WHERE id=?',(now(),note_id))
    return jsonify(serialize(find_note(note_id))),201 if request.method=='POST' else 200

@bp.post('/api/notes/<note_id>/items/reorder')
def reorder_items(note_id):
    find_note(note_id); data=payload(); db=get_db()
    with db:
        reorder('checklist_items',data.get('id'),data.get('before_id'),data.get('after_id'),note_id)
    return jsonify(serialize(find_note(note_id)))

@bp.route('/api/labels',methods=['GET','POST'])
def labels():
    db=get_db()
    if request.method=='GET':
        return jsonify([dict(x) for x in db.execute('SELECT * FROM labels ORDER BY name')])
    name=text(payload().get('name',''),80,'Label').strip()
    if not name:
        raise Invalid('Give the label a name.')
    label_id=uid()
    with db:
        db.execute('INSERT INTO labels VALUES(?,?,?)',(label_id,name,now()))
    return jsonify(id=label_id,name=name),201

@bp.route('/api/labels/<label_id>',methods=['PATCH','DELETE'])
def edit_label(label_id):
    db=get_db()
    if not db.execute('SELECT 1 FROM labels WHERE id=?',(label_id,)).fetchone():
        raise Invalid('Label not found.',404)
    with db:
        if request.method=='DELETE':
            db.execute('DELETE FROM labels WHERE id=?',(label_id,))
        else:
            name=text(payload().get('name',''),80,'Label').strip()
            if not name:
                raise Invalid('Give the label a name.')
            db.execute('UPDATE labels SET name=? WHERE id=?',(name,label_id))
    return jsonify(ok=True)

@bp.put('/api/notes/<note_id>/labels')
def assign_labels(note_id):
    find_note(note_id); db=get_db()
    with db:
        set_labels(note_id,payload().get('label_ids',[]))
    return jsonify(serialize(find_note(note_id)))

DEFAULT_SETTINGS={'theme':'system','view':'grid','density':'comfortable','move_completed':True}
@bp.route('/api/settings',methods=['GET','PUT'])
def settings():
    db=get_db()
    if request.method=='PUT':
        data=payload()
        with db:
            for key,value in data.items():
                if key not in DEFAULT_SETTINGS:
                    raise Invalid('Unknown setting.')
                options={'theme':('light','dark','system'),'view':('grid','list'),'density':('compact','comfortable'),'move_completed':(True,False)}
                if value not in options[key]:
                    raise Invalid('Invalid setting value.')
                db.execute('INSERT OR REPLACE INTO settings VALUES(?,?)',(key,json.dumps(value)))
    return jsonify(DEFAULT_SETTINGS|{x['key']:json.loads(x['value']) for x in db.execute('SELECT * FROM settings')})
