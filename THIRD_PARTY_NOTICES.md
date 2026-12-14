# Third-party notices

Gaia Leaf bundles or depends on the following open-source software. All are permissively licensed.
No icon sets, CDNs or remote assets are used: the logo and every icon are original inline SVG written for this project. Two fonts are bundled and served from your own server.

| Component | Use | License |
|---|---|---|
| Flask, Werkzeug, Jinja2, MarkupSafe, itsdangerous, click, blinker | Backend web framework | BSD-3-Clause |
| Waitress | Production WSGI server | ZPL-2.1 |
| Pillow | Image validation, resize, EXIF stripping | MIT-CMU (HPND) |
| React, React DOM | Frontend (bundled into `dist/`) | MIT |
| Vite, Vitest | Build and unit tests (dev only) | MIT |
| Fraunces, Inter (`public/fonts/`, Latin subsets) | Headings / writing, and interface text | SIL OFL 1.1 (`public/fonts/OFL.txt`) |
| Playwright, axe-core, Lighthouse | End-to-end, accessibility and audit tooling (dev only) | Apache-2.0 / MPL-2.0 |

Exact versions are pinned in `requirements.lock.txt` and `package-lock.json`.
