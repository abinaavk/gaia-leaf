"""Portable JSON with image bytes, Markdown ZIP and additive, transactional import."""
import base64
import binascii
import io
import json
import re
import zipfile
from pathlib import Path
from flask import Blueprint, current_app, jsonify, request, send_file
from core import Invalid, create_note, get_db, now, payload, serialize_many, text, timestamp, uid
from routes.media import store_image
bp=Blueprint('transfer',__name__)

def export_data():
    db=get_db(); notes=serialize_many(db.execute('SELECT * FROM notes ORDER BY position,id').fetchall())
    images=Path(current_app.config['DATA_PATH'])/'images'
    for note in notes:
        for image in note['images']:
            image['data']=base64.b64encode((images/image['filename']).read_bytes()).decode('ascii')
    return {'format':'gaia-leaf','version':1,'exported_at':now(),'notes':notes,
            'labels':[dict(x) for x in db.execute('SELECT * FROM labels ORDER BY name')]}

@bp.get('/api/export.json')
def export_json():
    response=jsonify(export_data())
    response.headers['Content-Disposition']='attachment; filename="gaia-leaf.json"'
    return response

@bp.get('/api/export.zip')
def export_zip():
    data=export_data(); buffer=io.BytesIO()
    with zipfile.ZipFile(buffer,'w',zipfile.ZIP_DEFLATED) as archive:
        archive.writestr('gaia-leaf.json',json.dumps(data,ensure_ascii=False,indent=2))
        for note in data['notes']:
            name=re.sub(r'[^\w .-]','_',note['title'],flags=re.UNICODE).strip(' .')[:100] or 'Untitled'
            # JSON strings are valid YAML scalars, including embedded newlines and colons.
            fields={key:note[key] for key in ('id','type','color','created_at','updated_at','reminder_at','reminder_repeat','reminder_done','pinned','archived','trashed_at')}
            fields['title']=note['title']; fields['labels']=[x['name'] for x in note['labels']]
            front='---\n'+'\n'.join(k+': '+json.dumps(v,ensure_ascii=False) for k,v in fields.items())+'\n---\n\n'
            body=note['body'] if note['type']=='text' else '\n'.join(('  ' if x['indent'] else '')+'- ['+('x' if x['checked'] else ' ')+'] '+x['text'] for x in note['items'])
            for image in note['images']:
                archive.writestr('images/'+image['filename'],base64.b64decode(image['data']))
                body+='\n\n![Image](../images/'+image['filename']+')'
            archive.writestr('notes/'+name+'-'+note['id'][:8]+'.md',front+body+'\n')
    buffer.seek(0)
    return send_file(buffer,mimetype='application/zip',as_attachment=True,download_name='gaia-leaf.zip')

@bp.post('/api/import')
def import_json():
    data=payload()
    if data.get('format')!='gaia-leaf' or data.get('version')!=1 or not isinstance(data.get('notes'),list) or len(data['notes'])>10000:
        raise Invalid('Choose a Gaia Leaf v1 JSON export (up to 10,000 notes per import).')
    db=get_db(); paths_before={p.name for p in (Path(current_app.config['DATA_PATH'])/'images').iterdir()}
    try:
        with db:
            label_map={}
            labels=data.get('labels',[])
            if not isinstance(labels,list) or len(labels)>1000:
                raise Invalid('Invalid labels in import.')
            for label in labels:
                if not isinstance(label,dict):
                    raise Invalid('Invalid label.')
                name=text(label.get('name',''),80,'Label').strip()
                if not name:
                    raise Invalid('Empty label name.')
                old_id=text(label.get('id',''),100,'Label ID')
                existing=db.execute('SELECT id FROM labels WHERE name=?',(name,)).fetchone()
                label_id=existing['id'] if existing else uid()
                if not existing:
                    db.execute('INSERT INTO labels VALUES(?,?,?)',(label_id,name,now()))
                label_map[old_id]=label_id
            for note in data['notes']:
                if not isinstance(note,dict):
                    raise Invalid('Invalid note.')
                note_id=create_note(note)
                for key in ('created_at','updated_at','trashed_at'):
                    if note.get(key):
                        db.execute(f'UPDATE notes SET {key}=? WHERE id=?',(timestamp(note[key]),note_id))
                assigned=note.get('labels',[])
                if not isinstance(assigned,list) or len(assigned)>100:
                    raise Invalid('Invalid note labels.')
                for label in assigned:
                    if not isinstance(label,dict) or label.get('id') not in label_map:
                        raise Invalid('Missing label in export.')
                    db.execute('INSERT OR IGNORE INTO note_labels VALUES(?,?)',(note_id,label_map[label['id']]))
                images=note.get('images',[])
                if not isinstance(images,list) or len(images)>10:
                    raise Invalid('Too many images.')
                for image in images:
                    if not isinstance(image,dict):
                        raise Invalid('Invalid image.')
                    raw=base64.b64decode(text(image.get('data',''),21*1024*1024,'Image data'),validate=True)
                    store_image(note_id,raw)
    except (ValueError,TypeError,KeyError,binascii.Error) as exc:
        if isinstance(exc,Invalid):
            raise
        raise Invalid('The import contains invalid data.')
    finally:
        # Rollback leaves no new attachment rows; clean uncommitted image files as well.
        valid={x[0] for x in db.execute('SELECT filename FROM attachments')}
        valid|={'thumb-'+x for x in list(valid)}
        for file in (Path(current_app.config['DATA_PATH'])/'images').iterdir():
            if file.name not in valid and file.name not in paths_before:
                file.unlink()
    return jsonify(imported=len(data['notes'])),201
