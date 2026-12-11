"""Application factory, local CLI and single-process Waitress launcher."""
import argparse
import json
import logging
import os
import re
import secrets
import shutil
import socket
import sqlite3
import threading
from datetime import timedelta
from pathlib import Path
try:
    from flask import Flask, jsonify, request, send_from_directory, session
except ModuleNotFoundError:
    if __name__!='__main__':
        raise
    from bootstrap import use_project_venv
    use_project_venv()
from werkzeug.exceptions import HTTPException
from werkzeug.middleware.proxy_fix import ProxyFix
from core import VERSION, WRITE_LOCK, Invalid, StartupError, close_db, get_db, migrate, purge

BASE=Path(__file__).resolve().parent

def create_app(config=None, start_maintenance=True):
    app=Flask(__name__,static_folder=None)
    data=Path(os.getenv('GLEAF_DATA',str(BASE/'data'))).resolve()
    app.config.update(DATA_PATH=str(data),DB_PATH=str(data/'leaf.db'),MAX_CONTENT_LENGTH=16*1024*1024,
        SESSION_COOKIE_HTTPONLY=True,SESSION_COOKIE_SAMESITE='Lax',SESSION_COOKIE_SECURE=os.getenv('GLEAF_SECURE_COOKIE')=='1',
        PERMANENT_SESSION_LIFETIME=timedelta(days=30))
    if config:
        app.config.update(config)
    data=Path(app.config['DATA_PATH'])
    app.config['DB_PATH']=str(data/'leaf.db')
    key=data/'session.key'
    try:
        data.mkdir(parents=True,exist_ok=True,mode=0o700)
        (data/'images').mkdir(exist_ok=True,mode=0o700)
        if not key.exists():
            # Write then link: concurrent workers never read a half-written key.
            temp=data/f'.session.key.{os.getpid()}'
            fd=os.open(temp,os.O_CREAT|os.O_TRUNC|os.O_WRONLY,0o600)
            with os.fdopen(fd,'w') as handle:
                handle.write(secrets.token_hex(32))
            try:
                os.link(temp,key)
            except FileExistsError:
                pass
            finally:
                temp.unlink()
        app.config['SECRET_KEY']=key.read_text()
        migrate(app.config['DB_PATH'])
    except (OSError,sqlite3.OperationalError) as exc:
        if isinstance(exc,sqlite3.OperationalError) and not re.search('readonly|unable to open|disk I/O',str(exc)):
            raise
        raise StartupError(f'Gaia Leaf cannot use its data folder {data}: {exc}. Set GLEAF_DATA to a writable folder.') from exc
    if os.getenv('GLEAF_PASSWORD'):
        from auth import password_from_env
        password_from_env(app,os.environ['GLEAF_PASSWORD'])
    app.teardown_appcontext(close_db)
    if os.getenv('GLEAF_TRUST_PROXY')=='1':
        # Exactly one trusted ingress; bind to loopback and strip client forwarding headers there.
        app.wsgi_app=ProxyFix(app.wsgi_app,x_for=1,x_proto=1)

    @app.before_request
    def protect():
        if not request.path.startswith('/api/'):
            return
        if request.method not in ('GET','HEAD','OPTIONS') and request.headers.get('X-Request')!='GaiaLeaf':
            raise Invalid('Missing X-Request: GaiaLeaf header.',403)
        if request.path in ('/api/health','/api/login'):
            return
        credential=get_db().execute('SELECT session_version FROM credentials WHERE id=1').fetchone()
        if not credential or session.get('version')!=credential['session_version']:
            raise Invalid('Please sign in to continue.',401)

    @app.before_request
    def lock_writes():
        if request.method not in ('GET','HEAD','OPTIONS'):
            WRITE_LOCK.acquire()
            request.environ['gleaf.write_lock']=True

    @app.teardown_request
    def unlock(_):
        if request.environ.pop('gleaf.write_lock',False):
            WRITE_LOCK.release()

    @app.after_request
    def headers(response):
        response.headers.update({
            'Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' blob: data:; connect-src 'self'; font-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'; worker-src 'self'",
            'X-Content-Type-Options':'nosniff','Referrer-Policy':'same-origin','X-Frame-Options':'DENY',
            'Permissions-Policy':'camera=(), microphone=(), geolocation=()'})
        if request.path.startswith('/api/images/') and response.status_code==200:
            # Image ids never change content: let the signed-in browser keep them (big saving on phones).
            response.headers['Cache-Control']='private, max-age=31536000, immutable'
        elif request.path.startswith('/api/') or request.path in ('/','/sw.js'):
            response.headers['Cache-Control']='no-store'
        if request.path=='/sw.js':
            response.headers['Service-Worker-Allowed']='/'
        return response

    @app.errorhandler(Invalid)
    def invalid(error):
        return jsonify(error='invalid_request' if error.status<500 else 'server_error',message=str(error)),error.status

    @app.errorhandler(HTTPException)
    def http_error(error):
        return jsonify(error=error.name.lower().replace(' ','_'),message=error.description),error.code

    @app.errorhandler(sqlite3.IntegrityError)
    def conflict(_):
        return jsonify(error='conflict',message='That name already exists or an item no longer exists.'),409

    @app.errorhandler(Exception)
    def unexpected(error):
        app.logger.exception('Request failed')
        return jsonify(error='server_error',message='Something went wrong. Please try again.'),500

    from auth import bp as auth_bp
    from routes.notes import bp as notes_bp
    from routes.media import bp as media_bp
    from routes.transfer import bp as transfer_bp
    for bp in (auth_bp,notes_bp,media_bp,transfer_bp):
        app.register_blueprint(bp)

    @app.get('/api/health')
    def health():
        return jsonify(ok=True,version=VERSION)

    @app.get('/')
    @app.get('/<path:path>')
    def shell(path='index.html'):
        # No fallback for arbitrary paths: never expose source or data files.
        if path=='share':
            path='index.html'
        return send_from_directory(BASE/'dist',path)

    purge(data)
    if start_maintenance and not app.config.get('TESTING'):
        stop=threading.Event()
        def maintain():
            while not stop.wait(3600):
                try:
                    purge(data)
                except Exception:
                    app.logger.exception('Trash maintenance failed')
        threading.Thread(target=maintain,daemon=True,name='leaf-maintenance').start()
        app.extensions['maintenance_stop']=stop
    return app

_wsgi_app=None

def __getattr__(name):
    # Lazy WSGI entry point so `gunicorn app:app` works without creating the app on plain import (tests, CLI).
    global _wsgi_app
    if name=='app':
        if _wsgi_app is None:
            try:
                _wsgi_app=create_app()
            except AttributeError as exc:
                # Otherwise gunicorn would hide the real cause behind "Failed to find attribute 'app'".
                raise StartupError(f'Gaia Leaf failed to start: {exc!r}') from exc
        return _wsgi_app
    raise AttributeError(name)

def ensure_port(host,port):
    try:
        with socket.socket(socket.AF_INET6 if ':' in host else socket.AF_INET,socket.SOCK_STREAM) as sock:
            sock.bind((host,port))
    except OSError as exc:
        raise SystemExit(f'Cannot start Gaia Leaf: {host}:{port} is unavailable. Stop the other service or set GLEAF_PORT. ({exc})')

def backup(app,destination):
    target=Path(destination).resolve()
    source=Path(app.config['DATA_PATH']).resolve()
    if target==source or source in target.parents:
        raise SystemExit('Choose a backup path outside the active data directory.')
    target.mkdir(parents=True,exist_ok=False)
    with WRITE_LOCK, app.app_context():
        with sqlite3.connect(target/'leaf.db') as copy:
            get_db().backup(copy)
        shutil.copytree(source/'images',target/'images')
    print(f'Backup created: {target} (credentials included; store privately).')

def main():
    parser=argparse.ArgumentParser(description='Gaia Leaf private notes server')
    parser.add_argument('command',nargs='?',choices=['backup'])
    parser.add_argument('path',nargs='?')
    args=parser.parse_args()
    if args.command=='backup':
        if not args.path:
            parser.error('backup requires a destination path')
        try:
            app=create_app(start_maintenance=False)
        except StartupError as exc:
            raise SystemExit(str(exc)) from None
        backup(app,args.path)
        return
    host=os.getenv('GLEAF_HOST','127.0.0.1')
    port=int(os.getenv('GLEAF_PORT','8003'))
    ensure_port(host,port)
    try:
        app=create_app()
    except StartupError as exc:
        raise SystemExit(str(exc)) from None
    with app.app_context():
        if not get_db().execute('SELECT 1 FROM credentials').fetchone():
            raise SystemExit('No password configured. Set GLEAF_PASSWORD, or run python3 auth.py set-password or python3 install.py first.')
    from waitress import serve
    print(f'Gaia Leaf listening on http://{host}:{port}',flush=True)
    serve(app,host=host,port=port,threads=12,max_request_body_size=16*1024*1024)

if __name__=='__main__':
    main()
