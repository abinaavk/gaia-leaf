# Architecture

- `app.py` — `create_app()` factory, security headers, CSRF check, Waitress launcher, `backup` CLI.
- `core.py` — SQLite connection (WAL, foreign keys), numbered migrations (`migrations/`), serialization, position/rebalance helpers, trash and orphan-image purge.
- `auth.py` — login (scrypt, persisted rate limit), `set-password` CLI.
- `routes/` — `notes.py` (notes, items, labels, settings, search), `media.py` (images), `transfer.py` (export/import).
- `frontend/` — React + plain CSS variables; built by Vite into `dist/` (committed) with a generated service worker.
- Writes are serialised by a process-wide lock; reads are concurrent (WAL).
