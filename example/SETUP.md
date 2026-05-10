# Setup (Docker + MySQL)

This example runs **PHP (Apache)** and **MySQL 8** via Docker Compose: PHP reads **`wall_artworks`** only (image URLs, links, wall placement) and embeds that JSON; **`public/room.js`** holds everything else (room dimensions, camera, auto-rotation speed, lighting, orbit zoom).

For a fuller map of files and extension points, see **[BUILD_ME.md](./BUILD_ME.md)**. Full build guide from clone to deploy: **[../BUILD_THIS.md](../BUILD_THIS.md)**.

## Prerequisites

- [**Docker Desktop**](https://docs.docker.com/desktop/) (or another Docker engine) **with Compose v2**, so these work:

```bash
docker --version
docker compose version
```

If `docker: command not found`, install Docker Desktop (macOS/Windows) or Docker Engine + Compose plugin (Linux), then restart your terminal.

## Run locally

From **`example/`**:

```bash
docker compose up --build
```

On first boot, MySQL initializes from `sql/init.sql`. Wait until the log shows the stack healthy and Apache responding (Compose waits on MySQL healthcheck before starting `web`).

Open **http://localhost:8080**

**Edit wall textures & links:** **http://localhost:8080/images/** — upload images (JPEG/PNG/GIF/WebP) or paste URLs; files are stored under **`public/uploads/art/`** and referenced as **`/uploads/art/…`** in MySQL. Optionally set **`ROOM_IMAGES_EDIT_SECRET`** on **`web`** so saves require that secret; **`ROOM_ART_UPLOAD_MAX_BYTES`** caps upload size (default 6 MB). If uploads fail, ensure **`post_max_size`** / **`upload_max_filesize`** in PHP allow your file size (Docker image defaults are usually sufficient).

**Controls:** drag with the primary mouse button to orbit around the room; scroll wheel to zoom in and out. Click a wall image (from inside the room) to open it full-window over the scene (wheel zooms the image; click the dark backdrop or press Escape to close). Auto-spin keeps running in the background.

**Auto-spin & lighting:** edit the **`ALL_CAPS`** tunables at the top of **`public/room.js`** (not stored in MySQL), e.g. **`AUTO_ROTATION_RADIANS_PER_SECOND`**, **`LIGHT_*`**, **`WALL_PAINT_*`**, **`HULL_RGB_*`**.

- **Web:** host port `8080` → Apache + PHP.
- **MySQL:** host port `3306` (optional). Credentials match `docker-compose.yml` (`room` / `roompass`, database `room_app`). Inspect or edit rows, then reload the browser.

## Stop

```bash
docker compose down
```

## Reset database (re-seed)

Remove the named volume so MySQL runs `init.sql` again on next start:

```bash
docker compose down -v
docker compose up --build
```

## Run without Docker

Install MySQL/MariaDB locally, create database `room_app`, import `sql/init.sql`, enable **`pdo_mysql`** in PHP, and serve **`public/`** with Apache, nginx + php-fpm, or `php -S`. Set environment variables before starting PHP:

| Variable | Example |
|----------|---------|
| `DB_HOST` | `127.0.0.1` |
| `DB_NAME` | `room_app` |
| `DB_USER` | your user |
| `DB_PASS` | your password |

Document root must be **`public/`** so `index.php` and `room.js` URLs resolve.

## Troubleshooting

| Issue | What to try |
|--------|----------------|
| Port 8080 or 3306 already in use | Edit ports in `docker-compose.yml` or stop conflicting services. |
| PHP shows DB error on first seconds | Wait for MySQL init; if it persists, run `docker compose logs db web`. |
| External images missing | Browser needs network; seed URLs use picsum.photos (CORS + TLS). |
| Old DB still has a `settings` table | Harmless; optional `DROP TABLE settings;`. Fresh `docker compose down -v` uses only `wall_artworks`. |
