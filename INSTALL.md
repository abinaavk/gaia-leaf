# Installing and operating Gaia Leaf

## Requirements
Python 3.11+ on Linux, macOS or Windows. Node is **not** needed to run the app (the built frontend is committed in `dist/`).

## First run
```bash
git clone https://github.com/abinaavk/gaia-leaf.git
cd gaia-leaf
python3 install.py
```
`install.py` creates `.venv`, installs pinned requirements, asks for a password on first run only (hidden, entered twice, at least 12 characters), runs migrations, starts the server and prints `Gaia Leaf is ready: http://127.0.0.1:8003` once `/api/health` answers.

Options: `--port N`, `--data PATH`, `--no-start`.

Start later with `.venv/bin/python app.py`. Reset the password (and sign out every session) with `.venv/bin/python auth.py set-password`.
If the port is taken, Gaia Leaf exits with a clear message; pick another with `GLEAF_PORT`.

## Configuration
| Variable | Default | Meaning |
|---|---|---|
| `GLEAF_HOST` | `127.0.0.1` | Interface to bind. Keep it on loopback and put a TLS proxy in front. |
| `GLEAF_PORT` | `8003` | Listen port. |
| `GLEAF_DATA` | `./data` | Database, session key and `images/`. Back this up. |
| `GLEAF_SECURE_COOKIE` | off | `1` marks the session cookie `Secure`. Required when served over HTTPS. |
| `GLEAF_PASSWORD` | unset | Optional. Sets (or changes) the password on start, min 12 characters. For hosting panels without a terminal. |
| `GLEAF_TRUST_PROXY` | off | `1` trusts exactly one proxy hop for client IP and scheme (login rate limit uses the IP). Only set it behind Nginx / Cloudflare Tunnel that overwrites `X-Forwarded-*`. |

## Running as a service (systemd)
Edit the placeholders in `deploy/gaia-leaf.service` (`User=`, paths), then:
```bash
sudo cp deploy/gaia-leaf.service /etc/systemd/system/
sudo systemctl daemon-reload && sudo systemctl enable --now gaia-leaf
```
The unit makes only the data directory writable.

## HTTPS (always)
Never expose Gaia Leaf over plain HTTP: the password and session cookie would travel in clear text. Use either
- **Cloudflare Tunnel**: `deploy/cloudflared.example.yml` maps `leaf.gaiasentinel.online` to `http://127.0.0.1:8003`; or
- **Nginx**: `deploy/nginx.example.conf`.

Set `GLEAF_SECURE_COOKIE=1` and `GLEAF_TRUST_PROXY=1` for both.

## Backups
```bash
GLEAF_DATA=/var/lib/gaia-leaf .venv/bin/python app.py backup /var/backups/gaia-leaf/2026-01-01
```
This writes a consistent copy of the database (SQLite backup API, safe while running) plus the `images/` folder. The backup includes the password hash and session key, so store it privately. `deploy/backup.cron.example` shows a nightly backup synced to Backblaze B2 with rclone.
Restore: stop the service, copy `leaf.db` and `images/` from the backup into the data directory (and `session.key` if you want existing sessions to stay valid), start the service.
The Settings menu also offers JSON / Markdown exports, which never contain credentials.

## Updating
```bash
git pull
.venv/bin/pip install -r requirements.lock.txt
sudo systemctl restart gaia-leaf    # migrations run automatically at startup
```
Take a backup first. Migrations are numbered and never drop data.

## Developing
```bash
npm ci
npm run dev        # Vite on :5173, proxies /api to :8003
npm run build      # rewrites dist/ (commit it)
npm test           # Vitest
.venv/bin/pip install pytest && .venv/bin/python -m pytest
npx playwright install chromium && npm run test:e2e
npm run screenshots
```

## Troubleshooting
| Symptom | Fix |
|---|---|
| `127.0.0.1:8003 is unavailable` | Another process uses the port. Stop it or set `GLEAF_PORT`. |
| "No password configured" / "No password is set yet" | Set `GLEAF_PASSWORD` and restart, or run `python3 auth.py set-password`. |
| `No module named 'flask'` | Install the requirements into the venv: `venv/bin/pip install -r requirements.txt` (or `.venv/...` after `install.py`). |
| "cannot use its data folder" | `GLEAF_DATA` points somewhere the app user can't write. Point it at a writable folder. |
| `Control server error: ... /home/<user>/.gunicorn` | Harmless gunicorn 25+ warning when `$HOME` is read-only; add `--no-control-socket` to silence it. |
| Login says "Too many attempts" | 5 tries per IP per 15 minutes. Wait, or reset the password via the CLI (that clears the counter). |
| Login works over HTTP but loops over HTTPS | Set `GLEAF_SECURE_COOKIE=1`; behind a proxy also `GLEAF_TRUST_PROXY=1`. |
| Every login attempt counts against the proxy's IP | You are behind a proxy without `GLEAF_TRUST_PROXY=1`. |
| Old UI after update | Hard-reload once; the service worker refreshes the shell. |
| Image upload fails | Max 15 MB each, PNG/JPEG/WebP/GIF only, 10 per note; Nginx needs `client_max_body_size 20m`. |


## Running under gunicorn (hosting panels)

`app.py` exposes a WSGI `app`, so panels that start `gunicorn app:app` work. Use a single worker with threads, because write serialization and the maintenance job are per-process:

    gunicorn app:app -b 127.0.0.1:8003 -w 1 --threads 12

Two workers (`-w 2`) also work: migrations take a file lock and SQLite serializes writes. One worker with threads is still lighter.

Panels without a terminal: set the environment variable `GLEAF_PASSWORD` (at least 12 characters) and restart. Gaia Leaf stores only its scrypt hash. Changing the value replaces the password and signs out old sessions. You can remove the variable once you have signed in; the saved password stays.

With a terminal, run `python3 auth.py set-password` from the app folder. If the system Python has no Flask, the command re-runs itself with the project's `venv/` or `.venv/`. Use the same `GLEAF_DATA` as the panel, or leave it unset on both sides (default: `data/` next to `app.py`).

The data directory (`GLEAF_DATA`) must be writable. If it isn't, gunicorn stops with "Gaia Leaf cannot use its data folder" instead of restarting workers.
