import io
import json
import sqlite3
import zipfile
from datetime import datetime, timedelta, timezone
from pathlib import Path
import pytest
from PIL import Image
from app import backup, create_app, ensure_port
from core import StartupError
from auth import set_password
from core import get_db, migrate, purge, reorder

HEAD={'X-Request':'GaiaLeaf'}

def note(client,**kw):
    response=client.post('/api/notes',json={'title':'Garden','body':'Plant rosemary'}|kw)
    assert response.status_code==201,response.json
    return response.json

def test_auth_headers_rate_limit(guest):
    assert guest.get('/api/notes').status_code==401
    assert guest.post('/api/login',json={'password':'bad'}).status_code==403
    for _ in range(5):
        assert guest.post('/api/login',json={'password':'bad'},headers=HEAD).status_code==401
    assert guest.post('/api/login',json={'password':'test-only-password-123'},headers=HEAD).status_code==429
    response=guest.get('/api/health')
    assert response.json=={'ok':True,'version':'1.1.0'}
    assert "frame-ancestors 'none'" in response.headers['Content-Security-Policy']
    assert 'Access-Control-Allow-Origin' not in response.headers
    assert response.headers['X-Content-Type-Options']=='nosniff'

def test_persistent_rate_limit(app,guest):
    for _ in range(5):
        guest.post('/api/login',json={'password':'bad'},headers=HEAD)
    fresh=create_app({'TESTING':True,'DATA_PATH':app.config['DATA_PATH']},start_maintenance=False)
    assert fresh.test_client().post('/api/login',json={'password':'bad'},headers=HEAD).status_code==429

def test_cookie_reset_and_csrf(app,client):
    assert client.get('/api/me').status_code==200
    assert client.post('/api/notes',json={},headers={'X-Request':'wrong'}).status_code==403
    set_password(app,'a-different-password-123')
    assert client.get('/api/me').status_code==401

def test_cookie_attributes(guest):
    response=guest.post('/api/login',json={'password':'test-only-password-123'},headers=HEAD)
    cookie=response.headers['Set-Cookie']
    assert 'HttpOnly' in cookie and 'SameSite=Lax' in cookie

def test_crud_and_validation(client):
    item=note(client)
    updated=client.patch('/api/notes/'+item['id'],json={'title':'New','pinned':True,'color':'teal'}).json
    assert updated['title']=='New' and updated['pinned'] and updated['color']=='teal'
    for data in ({'color':'rainbow'},{'title':'x'*501},{'pinned':'yes'},{'reminder_at':'invalid'},{'type':'html'}):
        assert client.patch('/api/notes/'+item['id'],json=data).status_code==400
    assert client.get('/api/notes/'+item['id']).json['title']=='New'
    assert client.get('/api/notes/missing').status_code==404
    assert client.get('/api/notes?limit=banana').status_code==400

def test_checklist_crud_conversion_and_fts(client):
    item=note(client,body='Milk\nBread')
    url='/api/notes/'+item['id']
    converted=client.patch(url,json={'type':'checklist'}).json
    assert [x['text'] for x in converted['items']]==['Milk','Bread']
    added=client.post(url+'/items',json={'text':'Dragonfruit'}).json
    entry=added['items'][-1]
    assert client.patch(url+'/items',json={'id':entry['id'],'checked':True,'indent':1}).status_code==200
    assert client.get('/api/notes?q=drag').json['notes'][0]['id']==item['id']
    result=client.post(url+'/items/reorder',json={'id':entry['id'],'before_id':added['items'][0]['id']})
    assert result.json['items'][0]['text']=='Dragonfruit'
    assert client.delete(url+'/items',json={'id':entry['id']}).status_code==200
    assert not client.get('/api/notes?q=drag').json['notes']
    assert client.patch(url,json={'type':'text'}).json['body']=='Milk\nBread'

def test_labels_case_insensitive_and_cascade(client):
    a=note(client)
    label=client.post('/api/labels',json={'name':'Home'}).json
    assert client.post('/api/labels',json={'name':'home'}).status_code==409
    assert client.put('/api/notes/'+a['id']+'/labels',json={'label_ids':[label['id']]}).status_code==200
    assert len(client.get('/api/notes?label='+label['id']).json['notes'])==1
    assert client.patch('/api/labels/'+label['id'],json={'name':'House'}).status_code==200
    assert client.delete('/api/labels/'+label['id']).status_code==200
    assert client.get('/api/notes/'+a['id']).json['labels']==[]

def test_search_archived_excludes_trash_and_injection(client):
    a=note(client,title='Birdwatching',body='rosemary thyme',archived=True)
    b=note(client,title='Birdhouse')
    client.delete('/api/notes/'+b['id'])
    results=client.get('/api/notes?q=bird').json['notes']
    assert [x['id'] for x in results]==[a['id']]
    assert '⟦Birdwatching⟧' in results[0]['highlight']
    assert not client.get('/api/notes?q=%22%27%3B%20DROP%20TABLE%20notes--').json['notes']
    assert client.get('/api/notes?q=%22%22').status_code==200
    client.patch('/api/notes/'+a['id'],json={'body':'Lavender'})
    assert not client.get('/api/notes?q=rosem').json['notes']
    assert len(client.get('/api/notes?q=lav').json['notes'])==1

def test_reorder_and_rebalance(app,client):
    a=note(client,title='A'); b=note(client,title='B'); c=note(client,title='C')
    assert client.post('/api/notes/reorder',json={'id':c['id'],'after_id':a['id']}).status_code==200
    assert [x['title'] for x in client.get('/api/notes').json['notes']]==['B','A','C']
    with app.app_context(), get_db() as db:
        db.execute('UPDATE notes SET position=0 WHERE id=?',(b['id'],))
        db.execute('UPDATE notes SET position=0.00000001 WHERE id=?',(a['id'],))
        reorder('notes',c['id'],a['id'])
        assert db.execute('SELECT position FROM notes WHERE id=?',(a['id'],)).fetchone()[0]==1024
    client.patch('/api/notes/'+a['id'],json={'pinned':True})
    assert client.post('/api/notes/reorder',json={'id':c['id'],'before_id':a['id']}).status_code==400

def test_pagination(client):
    for i in range(5): note(client,title=str(i))
    a=client.get('/api/notes?limit=3').json
    b=client.get('/api/notes?limit=3&cursor='+a['cursor']).json
    assert len(a['notes'])==3 and len(b['notes'])==2 and b['cursor'] is None
    assert len({x['id'] for x in a['notes']+b['notes']})==5

def test_trash_restore_purge_orphans(app,client):
    a=note(client)
    assert client.delete('/api/notes/'+a['id']+'?permanent=1').status_code==400
    client.delete('/api/notes/'+a['id'])
    assert not client.get('/api/notes').json['notes']
    assert len(client.get('/api/notes?view=trash').json['notes'])==1
    client.post('/api/notes/'+a['id']+'/restore')
    assert len(client.get('/api/notes').json['notes'])==1
    with app.app_context(),get_db() as db:
        db.execute('UPDATE notes SET trashed_at=?',((datetime.now(timezone.utc)-timedelta(days=8)).isoformat(),))
    orphan=Path(app.config['DATA_PATH'])/'images'/'orphan.webp'; orphan.write_bytes(b'orphan')
    purge(app.config['DATA_PATH'])
    assert client.get('/api/notes/'+a['id']).status_code==404 and not orphan.exists()

def image_bytes(size=(20,30),fmt='PNG',exif=None):
    image=Image.new('RGB',size,(74,121,84)); stream=io.BytesIO()
    image.save(stream,format=fmt,**({'exif':exif} if exif else {})); stream.seek(0)
    return stream

@pytest.mark.parametrize('fmt',['PNG','JPEG','WEBP','GIF'])
def test_images_format_resize_private_metadata(app,client,fmt):
    a=note(client)
    exif=Image.Exif(); exif[270]='private metadata'
    response=client.post('/api/notes/'+a['id']+'/images',data={'image':(image_bytes((2100,100),fmt,exif if fmt=='JPEG' else None),'../../unsafe.jpg')})
    assert response.status_code==201,response.json
    image=response.json; assert image['width']==2000 and image['height']<=100
    path=Path(app.config['DATA_PATH'])/'images'/image['filename']
    decoded=Image.open(path)
    assert not decoded.getexif() and 'private metadata' not in str(decoded.info)
    assert client.get('/api/images/'+image['id']).headers['Cache-Control']=='private, max-age=31536000, immutable'
    assert client.get('/api/images/'+image['id']+'/thumb').status_code==200
    denied=app.test_client().get('/api/images/'+image['id'])
    assert denied.status_code==401 and denied.headers['Cache-Control']=='no-store'

def test_list_matches_single_note_and_logout_clears_cache(client):
    labels=[client.post('/api/labels',json={'name':name}).json for name in ('Zeta','alpha')]
    a=note(client,type='checklist',items=[{'text':'b','checked':True},{'text':'a','indent':1}],label_ids=[x['id'] for x in labels])
    b=note(client,title='Plain')
    client.post('/api/notes/'+b['id']+'/images',data={'image':(image_bytes(),'photo.png')})
    c=note(client,title='Bare')
    listed={n['id']:n for n in client.get('/api/notes').json['notes']}
    for n in (a,b,c):
        assert listed[n['id']]==client.get('/api/notes/'+n['id']).json
    assert [x['name'] for x in listed[a['id']]['labels']]==['alpha','Zeta']
    assert [x['text'] for x in listed[a['id']]['items']]==['b','a'] and len(listed[b['id']]['images'])==1
    assert client.post('/api/logout',json={}).headers['Clear-Site-Data']=='"cache"'

def test_image_spoof_limit_and_path_traversal(client):
    a=note(client); url='/api/notes/'+a['id']+'/images'
    assert client.post(url,data={'image':(io.BytesIO(b'<script>bad</script>'),'photo.png')}).status_code==400
    assert client.post(url,data={'image':(io.BytesIO(b'x'*(15*1024*1024+1)),'large.png')}).status_code==413
    for _ in range(10):
        assert client.post(url,data={'image':(image_bytes(),'photo.png')}).status_code==201
    assert client.post(url,data={'image':(image_bytes(),'extra.png')}).status_code==400
    for path in ('/data/leaf.db','/app.py','/api/images/../../app.py','/api/images/%2e%2e%2fapp.py','/../core.py'):
        assert client.get(path).status_code==404

def test_export_import_roundtrip_and_backup(app,client,tmp_path):
    a=note(client,type='checklist',items=[{'text':'Travel','checked':True,'indent':1}],reminder_at='2030-01-01T09:00:00Z',color='green')
    label=client.post('/api/labels',json={'name':'Trips'}).json
    client.put('/api/notes/'+a['id']+'/labels',json={'label_ids':[label['id']]})
    client.post('/api/notes/'+a['id']+'/images',data={'image':(image_bytes(),'photo.png')})
    data=client.get('/api/export.json').json
    assert 'password_hash' not in json.dumps(data) and 'session_version' not in json.dumps(data)
    response=client.post('/api/import',json=data)
    assert response.status_code==201,response.json
    notes=client.get('/api/notes').json['notes']
    assert len(notes)==2 and notes[0]['id']!=notes[1]['id']
    assert len(notes[0]['images'])==1 and len(notes[0]['labels'])==1
    assert notes[0]['items'][0]['checked'] and notes[0]['items'][0]['indent']==1
    archive=zipfile.ZipFile(io.BytesIO(client.get('/api/export.zip').data))
    markdown=[x for x in archive.namelist() if x.endswith('.md')]
    assert markdown and '- [x] Travel' in archive.read(markdown[0]).decode()
    assert 'gaia-leaf.json' in archive.namelist()
    backup(app,tmp_path/'backup')
    db=sqlite3.connect(tmp_path/'backup'/'leaf.db'); assert db.execute('SELECT count(*) FROM notes').fetchone()[0]==2
    assert len(list((tmp_path/'backup'/'images').iterdir()))==4

def test_import_rollback(client):
    data={'format':'gaia-leaf','version':1,'notes':[{'title':'good'},{'title':'x'*501}]}
    assert client.post('/api/import',json=data).status_code==400
    assert not client.get('/api/notes').json['notes']

def test_migrations_preserve_old_db(tmp_path):
    path=tmp_path/'old.db'; migrate(path)
    db=sqlite3.connect(path)
    db.execute("INSERT INTO labels VALUES('old','Keep me','2020-01-01')"); db.commit(); db.close()
    migrate(path)
    db=sqlite3.connect(path)
    assert db.execute('SELECT name FROM labels').fetchone()[0]=='Keep me'
    assert db.execute('SELECT count(*) FROM schema_version').fetchone()[0]==1

def test_reminders_repeat_month_edge(client):
    a=note(client,reminder_at='2030-01-31T09:00:00Z',reminder_repeat='monthly')
    result=client.patch('/api/notes/'+a['id'],json={'reminder_done':True}).json
    assert result['reminder_at'].startswith('2030-02-28') and not result['reminder_done']
    assert len(client.get('/api/notes?view=reminders').json['notes'])==1

def test_settings_validation(client):
    assert client.put('/api/settings',json={'theme':'dark','move_completed':False}).json['theme']=='dark'
    assert client.get('/api/settings').json['move_completed'] is False
    assert client.put('/api/settings',json={'theme':'neon'}).status_code==400
    assert client.put('/api/settings',json={'secret':'bad'}).status_code==400

def test_port_conflict():
    import socket
    with socket.socket() as occupied:
        occupied.bind(('127.0.0.1',0))
        with pytest.raises(SystemExit,match='unavailable'):
            ensure_port('127.0.0.1',occupied.getsockname()[1])

def test_login_without_password_explains_setup(tmp_path):
    fresh=create_app({'TESTING':True,'DATA_PATH':str(tmp_path/'empty')},start_maintenance=False).test_client()
    response=fresh.post('/api/login',json={'password':'anything-at-all'},headers=HEAD)
    assert response.status_code==503 and 'GLEAF_PASSWORD' in response.get_json()['message']

def test_password_from_env(tmp_path,monkeypatch):
    config={'TESTING':True,'DATA_PATH':str(tmp_path/'env')}
    monkeypatch.setenv('GLEAF_PASSWORD','panel-password-123')
    guest=create_app(config,start_maintenance=False).test_client()
    assert guest.post('/api/login',json={'password':'panel-password-123'},headers=HEAD).status_code==200
    assert guest.get('/api/notes').status_code==200
    # Restart with the same value keeps sessions; a new value replaces the password.
    create_app(config,start_maintenance=False)
    assert guest.get('/api/notes').status_code==200
    monkeypatch.setenv('GLEAF_PASSWORD','changed-password-456')
    create_app(config,start_maintenance=False)
    assert guest.get('/api/notes').status_code==401
    assert guest.post('/api/login',json={'password':'changed-password-456'},headers=HEAD).status_code==200
    monkeypatch.setenv('GLEAF_PASSWORD','short')
    with pytest.raises(StartupError):
        create_app(config,start_maintenance=False)
