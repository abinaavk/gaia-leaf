"""Starts a throwaway Gaia Leaf instance for the Playwright suite (temp data dir, fixed test password)."""
import os
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT))
PASSWORD = 'e2e-test-password-123'


def main():
    port = int(os.getenv('E2E_PORT', '8013'))
    data = tempfile.mkdtemp(prefix='gleaf-e2e-')
    os.environ['GLEAF_DATA'] = data
    from app import create_app
    from auth import set_password
    app = create_app()
    set_password(app, PASSWORD)
    from waitress import serve
    serve(app, host='127.0.0.1', port=port, threads=12)


if __name__ == '__main__':
    main()
