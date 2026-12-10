#!/usr/bin/env python3
"""One-command setup for Gaia Leaf: venv, dependencies, password (first run only), migrations, start."""
import argparse
import getpass
import os
import subprocess
import sys
import time
import urllib.request
import venv
from pathlib import Path

ROOT = Path(__file__).resolve().parent
VENV = ROOT / '.venv'


def venv_python():
    return VENV / ('Scripts/python.exe' if os.name == 'nt' else 'bin/python')


def ensure_venv():
    if sys.version_info < (3, 11):
        raise SystemExit('Gaia Leaf needs Python 3.11 or newer.')
    if not venv_python().exists():
        print('Creating virtual environment in .venv ...')
        try:
            venv.EnvBuilder(with_pip=True, clear=True).create(VENV)
        except (subprocess.CalledProcessError, OSError) as exc:
            raise SystemExit(f'Could not create a virtual environment ({exc}). '
                             'On Debian/Ubuntu run: sudo apt install python3-venv  (then re-run install.py).')
    lock = ROOT / 'requirements.lock.txt'
    reqs = lock if lock.exists() else ROOT / 'requirements.txt'
    print(f'Installing dependencies from {reqs.name} ...')
    subprocess.run([str(venv_python()), '-m', 'pip', 'install', '--quiet', '--disable-pip-version-check', '-r', str(reqs)], check=True)


def has_password(data):
    code = ("import sys;from app import create_app;from core import get_db;app=create_app(start_maintenance=False);"
            "ctx=app.app_context();ctx.push();sys.exit(0 if get_db().execute('SELECT 1 FROM credentials').fetchone() else 1)")
    return subprocess.run([str(venv_python()), '-c', code], cwd=ROOT, env=env(data)).returncode == 0


def env(data, port=None):
    e = dict(os.environ, GLEAF_DATA=str(data))
    if port:
        e['GLEAF_PORT'] = str(port)
    return e


def ready(host, port, tries=40):
    url = f'http://{host}:{port}/api/health'
    for _ in range(tries):
        try:
            with urllib.request.urlopen(url, timeout=1) as r:
                if r.status == 200 and b'"ok"' in r.read():
                    return True
        except OSError:
            time.sleep(0.25)
    return False


def main():
    p = argparse.ArgumentParser(description='Install and start Gaia Leaf.')
    p.add_argument('--port', type=int, default=int(os.getenv('GLEAF_PORT', '8003')))
    p.add_argument('--data', default=os.getenv('GLEAF_DATA', str(ROOT / 'data')))
    p.add_argument('--no-start', action='store_true', help='set everything up but do not start the server')
    args = p.parse_args()
    data = Path(args.data).resolve()
    host = os.getenv('GLEAF_HOST', '127.0.0.1')

    ensure_venv()
    data.mkdir(parents=True, exist_ok=True, mode=0o700)
    if not has_password(data):
        print('\nNo password is set yet. Choose one for your single Gaia Leaf account.')
        subprocess.run([str(venv_python()), 'auth.py', 'set-password'], cwd=ROOT, env=env(data), check=True)
    else:
        print('Password already configured (reset with: .venv/bin/python auth.py set-password).')
    if args.no_start:
        print(f'Setup complete. Start with: GLEAF_DATA={data} GLEAF_PORT={args.port} {venv_python()} app.py')
        return
    proc = subprocess.Popen([str(venv_python()), 'app.py'], cwd=ROOT, env=env(data, args.port))
    if not ready(host, args.port):
        code = proc.poll()
        proc.terminate()
        raise SystemExit(f'Gaia Leaf did not become healthy on {host}:{args.port}'
                         + (f' (server exited with code {code}; is the port busy?)' if code is not None else '.'))
    print(f'Gaia Leaf is ready: http://{host}:{args.port}')
    print('Press Ctrl+C to stop. For a permanent service see deploy/gaia-leaf.service.')
    try:
        proc.wait()
    except KeyboardInterrupt:
        proc.terminate()


if __name__ == '__main__':
    main()
