# Building the `example/` room project

This document describes exactly what is in **`example/`**, how to build and run it, and how the pieces connect. For day-to-day “clone and run” steps you can still use **[SETUP.md](./SETUP.md)**; this file adds architecture and extension detail.

## What you get

A minimal **LAMP-style** demo served from Docker:

| Layer | Responsibility |
|--------|------------------|
| **MySQL** | Stores **`wall_artworks`** rows only: wall face, image URL, link URL, UV placement, sort order. |
| **PHP (`public/index.php`)** | Connects with PDO, reads artworks, prints HTML and embeds JSON in `<script id="room-config">`. |
| **Vanilla WebGL (`public/room.js`)** | Everything else: room box, hull, lighting shaders, orbit camera, zoom clamped between inner and outer radii, picking, native tooltips (`title`), fullscreen canvas sizing. |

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
    ├── inc/
    │   └── art_upload.php ← shared upload validation + `public/uploads/art/` storage
    ├── uploads/art/      ← uploaded textures (gitignored blobs; `.gitkeep` keeps folder)
    ├── images/
    │   └── index.php     ← multipart form: file upload and/or URLs (`/images/`)
    └── room.js           ← WebGL client (single IIFE, no bundler)
```

## How data flows

1. Browser requests **`/`** → **`public/index.php`**.
2. PHP queries **`wall_artworks`** and emits JSON, e.g. `{ "artworks": [ … ] }`, inside **`#room-config`**.
3. **`room.js`** parses that JSON, builds **`CFG.artworks`**, loads textures from **`image_url`**, builds quads from **`wall`** + **`u_center`**, **`v_center`**, **`u_half`**, **`v_half`**, and uses **`link_url`** for clicks when the camera is inside the inner box.

Schema reference: **`sql/init.sql`** (`wall`, `image_url`, `link_url`, UV params, `sort_order`).

## Extending the example

### Add or change wall art

**Browser:** open **`/images/`** (e.g. **http://localhost:8080/images/**). Upload a file per slot or paste an image URL; **`link_url`** is always required. Saved uploads live under **`public/uploads/art/`** with paths like **`/uploads/art/{id}-{rand}.jpg`** stored in **`image_url`**. Docker Compose mounts **`./public/uploads`** writable over **`/var/www/html/uploads`** so the **`web`** container can write despite the read-only **`./public`** bind.

Optional env: **`ROOM_IMAGES_EDIT_SECRET`**, **`ROOM_ART_UPLOAD_MAX_BYTES`**.

**SQL:** Insert or update rows in **`wall_artworks`** (via SQL client or Compose exec). Reload the page. Remote URLs still work; **CORS** applies only to cross-origin image loads in the browser.

### Tune visuals or motion

Edit **`public/room.js`** at the top: **`AUTO_ROTATION_RADIANS_PER_SECOND`**, **`ROOM_WIDTH_MULTIPLIER`** / **`ROOM_DEPTH_MULTIPLIER`** (widen east–west / north–south vs **`ROOM_REF_HALF_RX`** / **`ROOM_REF_HALF_RZ`**), **`ROOM_HALF_RY`** (ceiling height), **`ART_QUAD_REF_HALF_*`** (defaults match room refs so pictures keep **constant world size** when multipliers change), **`LIGHT_*`**, **`HULL_*`**, **`CEILING_*`**, **`CAM_RADIUS_*`**, **`CANVAS_INTERNAL_RENDER_SCALE`**, **`CANVAS_INTERNAL_MAX_EDGE_PIXELS`**, **`CANVAS_MAX_DEVICE_PIXEL_RATIO`**, etc.

Refactor notes (same file):

- Shared fragment snippets: **`GLSL_HASH_VNOISE`**, **`GLSL_INTERIOR_WALL_SHADE`**, **`GLSL_INTERIOR_FLOOR_SHADE`**.
- Draw helpers: **`bindMvpNormLights`**, **`drawPosNormTriangles24`**.
- Art GPU upload: **`bufferUploadArtQuad`**.

### Run without Docker

Use local MySQL/MariaDB + PHP with **`pdo_mysql`**, set **`DB_HOST`**, **`DB_NAME`**, **`DB_USER`**, **`DB_PASS`** (see **`public/index.php`**), document root **`public/`**.

## Controls (client)

- **Drag**: Orbit the room.
- **Wheel**: Zoom in and out; radius stops at the inner shell and outer hull limits (no crossing through the origin).
- **Click**: Open **`link_url`** when the eye is inside the room interior (same ray test as hover).

---

If anything fails, see **[SETUP.md](./SETUP.md)** (troubleshooting table and logs commands).
