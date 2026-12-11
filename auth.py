"""Single-user authentication and the local password-reset command."""
import getpass
import secrets
import time
try:
    from flask import Blueprint, jsonify, request, session
except ModuleNotFoundError:
    if __name__!='__main__':
        raise
    from bootstrap import use_project_venv
    use_project_venv()
from werkzeug.security import check_password_hash, generate_password_hash
from core import Invalid, StartupError, get_db, payload, text

bp=Blueprint('auth',__name__)

def set_password(app,password):
    if len(password)<12 or len(password)>1024:
        raise Invalid('Password must be between 12 and 1,024 characters.')
    with app.app_context():
        db=get_db()
        with db:
            db.execute('INSERT OR REPLACE INTO credentials VALUES(1,?,?)',(generate_password_hash(password,method='scrypt'),secrets.token_hex(24)))
            db.execute('DELETE FROM login_attempts')

def password_from_env(app,password):
    """GLEAF_PASSWORD sets or changes the password on start, for hosting panels without a terminal."""
    if len(password)<12 or len(password)>1024:
        raise StartupError('GLEAF_PASSWORD must be between 12 and 1,024 characters.')
    with app.app_context():
        db=get_db()
        # Several gunicorn workers start at once: re-check under the write lock so only one rotates sessions.
        db.execute('BEGIN IMMEDIATE')
        try:
            credential=db.execute('SELECT password_hash FROM credentials WHERE id=1').fetchone()
            if credential is None or not check_password_hash(credential['password_hash'],password):
                db.execute('INSERT OR REPLACE INTO credentials VALUES(1,?,?)',(generate_password_hash(password,method='scrypt'),secrets.token_hex(24)))
                db.execute('DELETE FROM login_attempts')
            db.commit()
        except BaseException:
            db.rollback()
            raise

def prompt_password(app):
    while True:
        first=getpass.getpass('Choose a password (at least 12 characters): ')
        second=getpass.getpass('Repeat password: ')
        if first!=second:
            print('Passwords do not match. Try again.')
        elif len(first)<12 or len(first)>1024:
            print('Use 12–1,024 characters.')
        else:
            set_password(app,first)
            print('Password saved. Previous sessions have been signed out.')
            return

@bp.post('/api/login')
def login():
    password=text(payload().get('password',''),1024,'Password')
    db=get_db()
    if db.execute('SELECT 1 FROM credentials WHERE id=1').fetchone() is None:
        raise Invalid('No password is set yet. Set GLEAF_PASSWORD on the server and restart, or run python3 auth.py set-password.',503)
    ip=request.remote_addr or 'unknown'
    moment=time.time()
    with db:
        db.execute('DELETE FROM login_attempts WHERE at<?',(moment-900,))
        count=db.execute('SELECT count(*) FROM login_attempts WHERE ip=?',(ip,)).fetchone()[0]
        if count>=5:
            raise Invalid('Too many sign-in attempts. Try again in 15 minutes.',429)
        # Count successful attempts too: no unlimited guesses during concurrent requests.
        db.execute('INSERT INTO login_attempts VALUES(?,?)',(ip,moment))
    credential=db.execute('SELECT * FROM credentials WHERE id=1').fetchone()
    if credential is None or not check_password_hash(credential['password_hash'],password):
        raise Invalid('Incorrect password.',401)
    session.clear()
    session['version']=credential['session_version']
    session.permanent=True
    return jsonify(ok=True)

@bp.post('/api/logout')
def logout():
    session.clear()
    response=jsonify(ok=True)
    # Images are cached privately by the browser; drop them when signing out (HTTPS or localhost only).
    response.headers['Clear-Site-Data']='"cache"'
    return response

@bp.get('/api/me')
def me():
    return jsonify(authenticated=True)

if __name__=='__main__':
    import argparse
    from app import create_app
    parser=argparse.ArgumentParser(description='Reset Gaia Leaf password and invalidate sessions.')
    parser.add_argument('command',choices=['set-password'])
    parser.parse_args()
    try:
        app=create_app(start_maintenance=False)
    except StartupError as exc:
        raise SystemExit(str(exc)) from None
    prompt_password(app)
