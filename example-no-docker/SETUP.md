# Setup (no Docker)

This variant uses **SQLite** for structured data (same rough schema as the Docker/MySQL example) and PHP’s **built-in web server**. No separate database daemon.

## Prerequisites

- **PHP 8+** with **`pdo_sqlite`** enabled (common in default macOS/Homebrew builds).

Check:

```bash
php -v
php -m | grep -i sqlite
```

You should see `pdo_sqlite` (and often `sqlite3`). If `pdo_sqlite` is missing, enable/install it for your platform (e.g. Homebrew PHP usually includes it).

- **`sqlite3` CLI** (optional but recommended) to create the database file from the seed SQL.

```bash
which sqlite3
```

If absent, install via your OS package manager or use another SQLite client.

## One-time database setup

From **this directory** (`example-no-docker/`):

```bash
sqlite3 data/room.sqlite < sql/init.sqlite.sql
```

That creates `data/room.sqlite` with `settings` and `wall_artworks` rows.

To reset later (wiping local data):

```bash
rm -f data/room.sqlite
sqlite3 data/room.sqlite < sql/init.sqlite.sql
```

## Run the app

Serve the `public/` folder (document root must be `public` so `room.js` loads):

```bash
cd public
php -S localhost:8080
```

Open **http://localhost:8080/** in a browser.

**Controls:** drag with the primary mouse button to orbit around the room; scroll wheel to zoom in and out. Auto-spin keeps running in the background.

### Custom SQLite path

Point PHP at another file:

```bash
ROOM_SQLITE_PATH=/absolute/path/to/room.sqlite php -S localhost:8080 -t public
```

(Run from the repo root or ensure `-t` points at `example-no-docker/public`; mixing cwd and `-t` is easy to get wrong—simplest is `cd public` then `php -S localhost:8080` without `-t`.)

If using `-t public` from `example-no-docker/`:

```bash
ROOM_SQLITE_PATH="$(pwd)/data/room.sqlite" php -S localhost:8080 -t public
```

## Troubleshooting

| Issue | What to try |
|--------|----------------|
| Red error page about SQL / “unable to open database” | Run the `sqlite3 … init.sqlite.sql` step; ensure `data/` exists and is writable. |
| Blank textures | Browser needs network access for `picsum.photos` URLs; ad blockers or offline mode block images. |
| WebGL error | Use a normal desktop/mobile browser; some restricted environments disable WebGL. |

For Apache/nginx instead of `php -S`, point the vhost document root at **`public/`** and ensure PHP runs as the same user that can read `data/room.sqlite`.
