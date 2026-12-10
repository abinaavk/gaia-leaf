"""Lets `python3 app.py` / `python3 auth.py` work even when run with the system Python."""
import os
import sys
from pathlib import Path

BASE=Path(__file__).resolve().parent

def use_project_venv():
    # Called only when Flask is missing: re-run this command with the project's venv (install.py's .venv or a panel's venv).
    for name in ('.venv','venv'):
        venv=BASE/name
        python=venv/'bin'/'python'
        if python.exists() and any(venv.glob('lib/python3*/site-packages/flask')) and Path(sys.prefix).resolve()!=venv.resolve():
            os.execv(str(python),[str(python),*sys.argv])
    raise SystemExit('Flask is not installed for this Python. Run python3 install.py --no-start, '
                     'or install the requirements into your venv: venv/bin/pip install -r requirements.txt')
