# Changelog

## Unreleased

- The installed app's home-screen name (PWA short name) now reads "Gaia Leaf" instead of "Leaf", matching the app's name everywhere else.

## v1.3.0 — 2026-12-14

A new design: the warm-paper "Inkwell" look, built as a two-pane notes tool.

- List and editor side by side on computers and tablets; on phones the list fills the screen and a note opens full screen, with Back returning to the list where you left it.
- The editor is a page, not a pop-up: large serif title, labels and reminder as chips under it, a word count (or "3 of 7 done" for lists) and the save state always in view. On phones its tools sit at the bottom, above the keyboard.
- New notes are saved as soon as you start typing, so nothing is lost if the tab closes. Empty notes are still dropped. A new note can start from a photo.
- The list shows a title (or the first line), a short preview, up to three open checklist items you can tick in place, labels, reminder and "5 min ago". Pinned notes keep a dot. Hover actions on computers: pin, archive, delete.
- Views (Notes, Reminders, Archive, Trash) as tabs with a count of due reminders; labels as chips; search looks inside the label you are on.
- New settings on this device: your own order or last edited; Previews or Compact list; Serif or Sans writing font.
- More in the note menu: Copy text, Make a copy. `p`, `e` and `#` work on the open note as well as the focused row; `j` / `k` open notes beside the list as you move.
- Fonts (Fraunces, Inter) ship with the app and are cached for offline use; still no external requests.
- Fixed: search highlighting marked the text after a match instead of the match itself when the match started the text.

## v1.2.0 — 2026-12-11

A new look for phones and computers.

- One layout per screen size. Phones: a rounded search bar on top, a slide-out menu, and the "Take a note" bar docked at the bottom within reach of a thumb (it slides away while you scroll down). Tablets: a navigation rail with labels. Computers: a sidebar beside your notes that collapses to a rail with the menu button or `Ctrl+\`, and remembers your choice.
- Calmer colours: a soft green-tinted palette in light and dark, checked for contrast, with the same 12 note colours.
- Rounder, friendlier shapes: 16 px cards, pill buttons and chips, and a 24 px editor window. On phones the editor opens full height like a page, with its tools at the bottom.
- Page titles on Reminders, Archive, Trash and label views; the top bar lifts when you scroll.
- New: start a note with a photo straight from the note bar; `Ctrl/Cmd+K` hint in the search box; `g` `r` and `g` `t` go to Reminders and Trash.
- Smoother, quicker motion that follows the system's reduced-motion setting, and better support for Windows high-contrast mode.

## v1.1.0 — 2026-12-11

Phones and offline.

- Offline: the last loaded notes, labels and settings are kept on the device, so the app opens and shows your notes with no connection. Notes created and edits made offline are queued and sync on reconnect, when the app comes back to the front, or with "Sync now". Sign-out clears the device copy. Settings can turn it off.
- Phones: two columns on small screens, swipe a card sideways to archive or unarchive it, Back closes the editor, menus, search and the sidebar instead of leaving the app, the editor and "Take a note" sit above the on-screen keyboard, menus open as bottom sheets, safe-area padding for notched screens, 16 px fields so iOS doesn't zoom, checklist handles and delete buttons visible without hover, swipe between photos in the lightbox.
- Photos are resized to 2000 px in the browser before upload, so big phone photos upload fast and no longer hit the 40 megapixel or 15 MB limits; HEIC photos are converted where the browser can decode them.
- Faster note lists and exports: items, labels and images load in a few batched queries instead of three per note.
- Images are cached privately by the browser (cleared on sign-out) instead of downloaded again on every view.
- Popovers no longer close when the on-screen keyboard opens.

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
