# Changelog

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
