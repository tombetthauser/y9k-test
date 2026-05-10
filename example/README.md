# LAMP-style room example (Docker)

**Install and run:** [SETUP.md](./SETUP.md) · **Architecture & exact build layout:** [BUILD_ME.md](./BUILD_ME.md)

Minimal demo: **MySQL** stores **wall image rows only** (texture URL, link, wall face, placement); **PHP** embeds that list as JSON; **vanilla WebGL** (`room.js`) owns room size, camera, lighting, fullscreen canvas resolution (backing store × DPR), auto-spin, orbit/zoom through the origin, and interaction.

If you do not use Docker, see **`../example-no-docker/`** for the same UI backed by SQLite and `php -S`.

## Notes

- External texture URLs (picsum) require network access from the browser and CORS-friendly hosts.
- For a Raspberry Pi deployment, prefer ARM-compatible images or native packages; this Compose file targets typical desktop Docker (x86_64/ARM64).
