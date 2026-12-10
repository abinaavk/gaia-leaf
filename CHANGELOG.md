# Changelog

## v1.0.1 — 2026-12-10

Fixes for hosting panels that run `gunicorn app:app`.

- `GLEAF_PASSWORD` sets the password on start, so panels without a terminal can sign in. Sign-in explains how to set one when none exists.
- `python3 auth.py set-password` and `python3 app.py` re-run themselves with the project's `venv/` or `.venv/` when the system Python has no Flask.
- Several gunicorn workers can start at once: migrations and session key creation are safe to race.
- An unwritable data folder stops gunicorn with one clear message instead of restarting workers in a loop.

## v1.0.0 — 2026-12-10

First release.

- Keep-style notes: expanding "Take a note" bar, masonry grid / list view, editor modal with 500 ms autosave.
- Checklists (indent, drag reorder, completed section, convert to/from text), 12 colors in light and dark, labels, pin, archive, trash with 7-day purge and Undo snackbars.
- Reminders (quick options, custom date, repeat) with browser notifications while the app is open and an overdue banner.
- Images: up to 10 per note, real file-type validation, EXIF stripped, max edge 2000 px, thumbnails, lightbox; served only to a signed-in session.
- FTS5 search with prefix matching, highlighting and type / color / label filters.
- Export (Markdown ZIP + JSON), additive JSON import, `python app.py backup <path>` using the SQLite backup API.
- Installable PWA with share target and offline shell; keyboard shortcuts; light / dark / system theme; compact density.
- Single-user auth (scrypt, signed cookie, persisted login rate limit), CSRF header, strict CSP and security headers.
- `install.py` one-command setup, systemd / Nginx / cloudflared examples, CI.
