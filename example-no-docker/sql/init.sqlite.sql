PRAGMA foreign_keys = ON;

CREATE TABLE settings (
  k TEXT PRIMARY KEY,
  v TEXT NOT NULL
);

CREATE TABLE wall_artworks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  wall TEXT NOT NULL CHECK (wall IN ('north','south','east','west')),
  image_url TEXT NOT NULL,
  link_url TEXT NOT NULL,
  u_center REAL NOT NULL DEFAULT 0.5,
  v_center REAL NOT NULL DEFAULT 0.5,
  u_half REAL NOT NULL DEFAULT 0.18,
  v_half REAL NOT NULL DEFAULT 0.22,
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX idx_wall_sort ON wall_artworks (wall, sort_order);

INSERT INTO settings (k, v) VALUES
  ('room_half_rx', '2.5'),
  ('room_half_ry', '1.8'),
  ('room_half_rz', '3'),
  ('rotation_speed', '0.006'),
  ('camera_fov_deg', '72'),
  ('render_internal_w', '320'),
  ('render_internal_h', '240');

INSERT INTO wall_artworks (wall, image_url, link_url, u_center, v_center, u_half, v_half, sort_order) VALUES
  ('north', 'https://picsum.photos/id/220/128/160', 'https://en.wikipedia.org/wiki/Minimalism', 0.35, 0.52, 0.14, 0.18, 1),
  ('south', 'https://picsum.photos/id/433/128/160', 'https://en.wikipedia.org/wiki/WebGL', 0.62, 0.48, 0.16, 0.20, 2),
  ('east', 'https://picsum.photos/id/866/128/160', 'https://www.sqlite.org/', 0.45, 0.55, 0.15, 0.19, 3),
  ('west', 'https://picsum.photos/id/575/128/160', 'https://www.php.net/', 0.50, 0.50, 0.14, 0.17, 4);
