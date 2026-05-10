# Building the `example/` room project

This document describes exactly what is in **`example/`**, how to build and run it, and how the pieces connect. For day-to-day “clone and run” steps you can still use **[SETUP.md](./SETUP.md)**; this file adds architecture and extension detail.

## What you get

A minimal **LAMP-style** demo served from Docker:

| Layer | Responsibility |
|--------|------------------|
| **MySQL** | Stores **`wall_artworks`** rows only: wall face, image URL, link URL, UV placement, sort order. |
| **PHP (`public/index.php`)** | Connects with PDO, reads artworks, prints HTML and embeds JSON in `<script id="room-config">`. |
| **Vanilla WebGL (`public/room.js`)** | Everything else: room box, hull, lighting shaders, orbit camera, zoom through origin, picking, native tooltips (`title`), fullscreen canvas sizing. |

Room dimensions, spin speed, lighting, hull colors, etc. live as **`ALL_CAPS`** constants at the top of **`public/room.js`**, not in the database.

## Prerequisites

- **Docker** with **Compose v2** (`docker compose version`).
- A web browser with **WebGL** and network access if you use remote texture URLs (seed data uses `picsum.photos`).

## Build and run (recommended path)

From the **`example/`** directory (repository root is `y9k-test`; paths below assume you are **inside `example/`**):

```bash
cd example
docker compose up --build
```

What Compose does:

1. **`db`** — Starts **MySQL 8** with user/database/password from **`docker-compose.yml`**. On first create, it runs **`sql/init.sql`** from **`/docker-entrypoint-initdb.d/`**, which creates **`wall_artworks`** and inserts seed rows.
2. **`web`** — Builds **`Dockerfile`** (PHP 8.2 Apache + `pdo_mysql`), mounts **`./public`** read-only as the document root, and passes **`DB_HOST=db`** etc. so **`index.php`** can reach MySQL.

Wait until the **`db`** healthcheck passes (Compose starts **`web`** after **`db`** is healthy). Then open:

**http://localhost:8080**

Stop stacks:

```bash
docker compose down
```

Reset MySQL data and re-run **`init.sql`** on next boot:

```bash
docker compose down -v
docker compose up --build
```

## Verify the build

- **HTTP**: Browser loads without PHP fatal errors; canvas fills the window.
- **DB**: Optional — `docker compose exec db mysql -uroot -prootsecret -e 'USE room_app; SELECT id,wall FROM wall_artworks;'`
- **Ports**: Host **`8080`** → Apache; **`3306`** → MySQL (see **`docker-compose.yml`** if you need to change them).

## Project layout (`example/`)

```
example/
├── BUILD_ME.md           ← this file
├── SETUP.md              ← quick setup & troubleshooting
├── README.md             ← short pointer to SETUP + sibling demo
├── docker-compose.yml    ← db + web services, volume for init SQL
├── Dockerfile            ← PHP Apache image + mysqli/pdo_mysql
├── sql/
│   └── init.sql          ← schema + seed `wall_artworks`
└── public/
    ├── index.php         ← PDO → JSON embed + canvas markup + CSS
    └── room.js           ← WebGL client (single IIFE, no bundler)
```

## How data flows

1. Browser requests **`/`** → **`public/index.php`**.
2. PHP queries **`wall_artworks`** and emits JSON, e.g. `{ "artworks": [ … ] }`, inside **`#room-config`**.
3. **`room.js`** parses that JSON, builds **`CFG.artworks`**, loads textures from **`image_url`**, builds quads from **`wall`** + **`u_center`**, **`v_center`**, **`u_half`**, **`v_half`**, and uses **`link_url`** for clicks when the camera is inside the inner box.

Schema reference: **`sql/init.sql`** (`wall`, `image_url`, `link_url`, UV params, `sort_order`).

## Extending the example

### Add or change wall art

Insert or update rows in **`wall_artworks`** (via SQL client or Compose exec). Reload the page. Use **HTTPS** image URLs when possible; hosts must allow **CORS** image loads from your origin.

### Tune visuals or motion

Edit **`public/room.js`** at the top: **`AUTO_ROTATION_RADIANS_PER_SECOND`**, **`ROOM_HALF_*`**, **`LIGHT_*`**, **`HULL_*`**, **`CEILING_*`**, **`CAM_RADIUS_*`**, **`CANVAS_INTERNAL_RENDER_SCALE`** (below 1 = fewer GPU pixels, chunkier look), **`CANVAS_MAX_DEVICE_PIXEL_RATIO`** (cap HiDPI cost; try **1** for lowest sharpness on retina), etc.

Refactor notes (same file):

- Shared fragment snippets: **`GLSL_HASH_VNOISE`**, **`GLSL_INTERIOR_WALL_SHADE`**, **`GLSL_INTERIOR_FLOOR_SHADE`**.
- Draw helpers: **`bindMvpNormLights`**, **`drawPosNormTriangles24`**.
- Art GPU upload: **`bufferUploadArtQuad`**.

### Run without Docker

Use local MySQL/MariaDB + PHP with **`pdo_mysql`**, set **`DB_HOST`**, **`DB_NAME`**, **`DB_USER`**, **`DB_PASS`** (see **`public/index.php`**), document root **`public/`**.

For SQLite + `php -S`, use **`../example-no-docker/`** (different JSON shape; keep **`example/public/room.js`** in sync if you maintain both).

## Controls (client)

- **Drag**: Orbit (yaw inverted when orbit radius is negative).
- **Wheel**: Zoom; past the inner radius threshold the camera snaps to the opposite side of the origin so you can leave through the “far” walls.
- **Click**: Open **`link_url`** when the eye is inside the room interior (same ray test as hover).

---

If anything fails, see **[SETUP.md](./SETUP.md)** (troubleshooting table and logs commands).
