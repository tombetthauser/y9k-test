USE room_app;

ALTER TABLE wall_artworks
  ADD COLUMN rotation_deg DECIMAL(8,5) NOT NULL DEFAULT 0 AFTER v_half;

ALTER TABLE wall_artworks
  MODIFY COLUMN wall ENUM('north','south','east','west','floor') NOT NULL;
