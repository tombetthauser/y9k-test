USE room_app;

CREATE TABLE wall_artworks (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  wall ENUM('north','south','east','west','floor') NOT NULL,
  image_url VARCHAR(512) NOT NULL,
  link_url VARCHAR(512) NOT NULL,
  u_center DECIMAL(6,5) NOT NULL DEFAULT 0.50000,
  v_center DECIMAL(6,5) NOT NULL DEFAULT 0.50000,
  u_half DECIMAL(6,5) NOT NULL DEFAULT 0.18000,
  v_half DECIMAL(6,5) NOT NULL DEFAULT 0.22000,
  rotation_deg DECIMAL(8,5) NOT NULL DEFAULT 0.00000,
  sort_order INT NOT NULL DEFAULT 0,
  INDEX idx_wall_sort (wall, sort_order)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO wall_artworks (wall, image_url, link_url, u_center, v_center, u_half, v_half, sort_order) VALUES
  ('north', 'https://picsum.photos/id/220/128/160', 'https://en.wikipedia.org/wiki/Minimalism', 0.35, 0.52, 0.14, 0.18, 1),
  ('south', 'https://picsum.photos/id/433/128/160', 'https://en.wikipedia.org/wiki/WebGL', 0.62, 0.48, 0.16, 0.20, 2),
  ('east', 'https://picsum.photos/id/866/128/160', 'https://en.wikipedia.org/wiki/MySQL', 0.45, 0.55, 0.15, 0.19, 3),
  ('west', 'https://picsum.photos/id/575/128/160', 'https://www.php.net/', 0.50, 0.50, 0.14, 0.17, 4);
