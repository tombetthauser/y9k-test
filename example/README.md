# LAMP-style room example (Docker)

**Install and run:** [SETUP.md](./SETUP.md) · **Architecture & exact build layout:** [BUILD_ME.md](./BUILD_ME.md)

Minimal demo: **MySQL** stores **wall image rows only** (texture URL, link, wall face, placement); **PHP** embeds that list as JSON; **vanilla WebGL** (`room.js`) owns room size, camera, lighting, fullscreen canvas resolution (backing store × DPR), auto-spin, orbit zoom (clamped between inner and outer radii), and interaction.

End-to-end setup from scratch: **[../BUILD_THIS.md](../BUILD_THIS.md)**.

**Wall images:** after the stack is running, open **`/images/`** (e.g. **http://localhost:8080/images/**) to upload images or set image URLs, plus link URLs and wall face per row. Uploaded files are stored under **`public/uploads/art/`**.

## Notes

- External texture URLs (picsum) require network access from the browser and CORS-friendly hosts.
- For a Raspberry Pi deployment, prefer ARM-compatible images or native packages; this Compose file targets typical desktop Docker (x86_64/ARM64).
