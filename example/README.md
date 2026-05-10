# LAMP-style room example (Docker)

**Step-by-step install and run: [SETUP.md](./SETUP.md)**

Minimal demo: **MySQL** stores **wall image rows only** (texture URL, link, wall face, placement); **PHP** embeds that list as JSON; **vanilla WebGL** (`room.js`) owns room size, camera, render resolution, auto-spin speed, lighting, and interaction. Internal canvas resolution is intentionally low for a chunky look.

If you do not use Docker, see **`../example-no-docker/`** for the same UI backed by SQLite and `php -S`.

## Notes

- External texture URLs (picsum) require network access from the browser and CORS-friendly hosts.
- For a Raspberry Pi deployment, prefer ARM-compatible images or native packages; this Compose file targets typical desktop Docker (x86_64/ARM64).
