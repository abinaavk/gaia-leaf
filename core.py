"""SQLite storage, numbered migrations and validation. No network dependencies."""
try:
    import fcntl
except ImportError:  # Windows: single-process Waitress only
    fcntl = None
import json
import math
import os
import re
import sqlite3
import threading
import uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path
from flask import current_app, g

VERSION = '1.1.0'
COLORS = ('default','red','orange','yellow','green','teal','blue','darkblue','purple','pink','brown','grey')
WRITE_LOCK = threading.RLock()

def uid():
    return str(uuid.uuid4())

def now():
    return datetime.now(timezone.utc).isoformat(timespec='milliseconds')

class Invalid(ValueError):
    def __init__(self, message, status=400):
        self.status = status
        super().__init__(message)

class StartupError(RuntimeError):
    """Bad server setup. Not SystemExit: gunicorn halts on a worker boot error but restarts workers that exit."""

def connect(path):
    db = sqlite3.connect(path, timeout=30)
    db.row_factory = sqlite3.Row
    db.execute('PRAGMA foreign_keys=ON')
    db.execute('PRAGMA journal_mode=WAL')
    db.execute('PRAGMA busy_timeout=30000')
    return db

def migrate(path):
    # gunicorn starts several workers at once; one migrates while the others wait, then they see it applied.
    with open(f'{path}.migrate-lock', 'a') as lock:
        if fcntl:
            fcntl.flock(lock, fcntl.LOCK_EX)
        _migrate(path)

def _migrate(path):
    db = connect(path)
    db.execute('CREATE TABLE IF NOT EXISTS schema_version(version INTEGER PRIMARY KEY,applied_at TEXT NOT NULL)')
    for file in sorted((Path(__file__).parent / 'migrations').glob('[0-9]*.sql')):
        version = int(file.stem.split('_')[0])
        if not db.execute('SELECT 1 FROM schema_version WHERE version=?',(version,)).fetchone():
            # executescript owns its transaction; record the version in that same transaction.
            try:
                db.executescript('BEGIN IMMEDIATE;\n' + file.read_text() + f"\nINSERT INTO schema_version VALUES({version},CURRENT_TIMESTAMP);\nCOMMIT;")
            except Exception:
                db.rollback()
                raise
    db.close()

def get_db():
    if 'db' not in g:
        g.db = connect(current_app.config['DB_PATH'])
    return g.db

def close_db(_=None):
    db = g.pop('db',None)
    if db is not None:
        db.close()

def text(value, maximum, field='Text'):
    if not isinstance(value,str) or len(value)>maximum or '\x00' in value:
        raise Invalid(f'{field} must be text of at most {maximum:,} characters.')
    return value

def boolean(value):
    if not isinstance(value,bool) and value not in (0,1):
        raise Invalid('Expected a boolean.')
    return int(value)

def timestamp(value):
    if value is None or value == '':
        return None
    try:
        date = datetime.fromisoformat(text(value,50).replace('Z','+00:00'))
        if date.tzinfo is None:
            raise ValueError()
        return date.astimezone(timezone.utc).isoformat(timespec='milliseconds')
    except ValueError:
        raise Invalid('Use a date and time with a timezone.')

def payload():
    from flask import request
    data = request.get_json()
    if not isinstance(data,dict):
        raise Invalid('Expected a JSON object.')
    return data

def find_note(note_id):
    row = get_db().execute('SELECT * FROM notes WHERE id=?',(note_id,)).fetchone()
    if row is None:
        raise Invalid('Note not found.',404)
    return row

def serialize_many(rows):
    """Serialize notes with their items, labels and images in three queries per batch, not three per note."""
    db = get_db()
    results = []
    for row in rows:
        result = dict(row)
        for key in ('pinned','archived','reminder_done'):
            result[key] = bool(result[key])
        result['items'] = []; result['labels'] = []; result['images'] = []
        results.append(result)
    by_id = {r['id']:r for r in results}
    ids = list(by_id)
    # Stay well below SQLite's bound-parameter limit.
    for start in range(0, len(ids), 500):
        chunk = ids[start:start+500]
        marks = ','.join('?'*len(chunk))
        for x in db.execute(f'SELECT * FROM checklist_items WHERE note_id IN ({marks}) ORDER BY position,id',chunk):
            by_id[x['note_id']]['items'].append(dict(x) | {'checked':bool(x['checked'])})
        for x in db.execute(f'SELECT note_labels.note_id AS note_id,labels.* FROM labels JOIN note_labels ON labels.id=label_id WHERE note_id IN ({marks}) ORDER BY labels.name',chunk):
            label = dict(x); note_id = label.pop('note_id')
            by_id[note_id]['labels'].append(label)
        for x in db.execute(f'SELECT * FROM attachments WHERE note_id IN ({marks}) ORDER BY created_at,id',chunk):
            by_id[x['note_id']]['images'].append(dict(x))
    return results

def serialize(row):
    return serialize_many([row])[0]

def note_values(data):
    allowed = {'type','title','body','color','pinned','archived','reminder_at','reminder_repeat','reminder_done'}
    values = {}
    for key in allowed & data.keys():
        value = data[key]
        if key in ('title','body'):
            value = text(value,500 if key=='title' else 100000,key.title())
        elif key in ('pinned','archived','reminder_done'):
            value = boolean(value)
        elif key=='type' and value not in ('text','checklist'):
            raise Invalid('Unknown note type.')
        elif key=='color' and value not in COLORS:
            raise Invalid('Unknown color.')
        elif key=='reminder_repeat' and value not in (None,'daily','weekly','monthly','yearly'):
            raise Invalid('Unknown reminder repeat.')
        elif key=='reminder_at':
            value = timestamp(value)
        values[key]=value
    return values

def replace_items(note_id, items):
    if not isinstance(items,list) or len(items)>1000:
        raise Invalid('A checklist can contain up to 1,000 items.')
    clean=[]
    for i,item in enumerate(items):
        if not isinstance(item,dict):
            raise Invalid('Invalid checklist item.')
        clean.append((uid(),note_id,text(item.get('text',''),2000,'Item'),boolean(item.get('checked',False)),i*1024,boolean(item.get('indent',0))))
    db=get_db()
    db.execute('DELETE FROM checklist_items WHERE note_id=?',(note_id,))
    db.executemany('INSERT INTO checklist_items VALUES(?,?,?,?,?,?)',clean)

def create_note(data):
    db=get_db()
    values=note_values(data)
    if 'items' in data:
        # Validate before inserting, with transaction rollback supplied by the caller.
        values.setdefault('type','checklist')
    note_id=uid()
    position=db.execute('SELECT coalesce(min(position),1024)-1024 FROM notes').fetchone()[0]
    values |= {'id':note_id,'position':position,'created_at':now(),'updated_at':now()}
    db.execute(f"INSERT INTO notes({','.join(values)}) VALUES({','.join('?' for _ in values)})",tuple(values.values()))
    if 'items' in data:
        replace_items(note_id,data['items'])
    return note_id

def reorder(table, item_id, before_id=None, after_id=None, note_id=None):
    """Insert between validated neighbours. Rebalance only when floating gaps shrink."""
    if table not in ('notes','checklist_items'):
        raise Invalid('Invalid order.')
    db=get_db()
    row=db.execute(f'SELECT * FROM {table} WHERE id=?',(item_id,)).fetchone()
    if not row:
        raise Invalid('Item not found.',404)
    if table=='notes':
        where='pinned=? AND archived=? AND trashed_at IS NULL'
        args=(row['pinned'],row['archived'])
        if row['trashed_at']:
            raise Invalid('Restore this note before reordering.')
    else:
        if row['note_id']!=note_id:
            raise Invalid('Item not found.',404)
        where='note_id=?'
        args=(note_id,)
    rows=db.execute(f'SELECT id,position FROM {table} WHERE {where} AND id<>? ORDER BY position,id',args+(item_id,)).fetchall()
    ids=[r['id'] for r in rows]
    if before_id and before_id not in ids or after_id and after_id not in ids:
        raise Invalid('Reorder within the same section.')
    index=ids.index(before_id) if before_id else ids.index(after_id)+1 if after_id else len(rows)
    if before_id and after_id and ids.index(after_id)+1!=index:
        raise Invalid('Neighbours must be adjacent.')
    left=rows[index-1]['position'] if index else (rows[0]['position']-2048 if rows else -1024)
    right=rows[index]['position'] if index<len(rows) else left+2048
    if right-left<0.000001 or not math.isfinite((left+right)/2):
        for i,r in enumerate(rows):
            db.execute(f'UPDATE {table} SET position=? WHERE id=?',(i*1024,r['id']))
        left=(index-1)*1024
        right=index*1024
    db.execute(f'UPDATE {table} SET position=? WHERE id=?',((left+right)/2,item_id))

def purge(data_path):
    """Startup/hourly cleanup, serialized against writes including image uploads."""
    with WRITE_LOCK:
        db=connect(Path(data_path)/'leaf.db')
        try:
            cutoff=(datetime.now(timezone.utc)-timedelta(days=7)).isoformat(timespec='milliseconds')
            with db:
                db.execute('DELETE FROM notes WHERE trashed_at<?',(cutoff,))
            valid={r[0] for r in db.execute('SELECT filename FROM attachments')}
            valid |= {f'thumb-{x}' for x in list(valid)}
            for path in (Path(data_path)/'images').iterdir():
                if path.is_file() and path.name not in valid:
                    path.unlink()
        finally:
            db.close()
