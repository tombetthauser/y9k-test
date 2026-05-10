<?php
declare(strict_types=1);

header('Content-Type: text/html; charset=UTF-8');

$dbPath = getenv('ROOM_SQLITE_PATH');
if ($dbPath === false || $dbPath === '') {
    $dbPath = dirname(__DIR__) . '/data/room.sqlite';
}

$dsn = 'sqlite:' . $dbPath;

$error = null;
$config = null;

try {
    $pdo = new PDO($dsn, null, null, [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
    ]);

    $settingsStmt = $pdo->query('SELECT k, v FROM settings');
    $settingsRows = $settingsStmt->fetchAll();
    $settings = [];
    foreach ($settingsRows as $row) {
        $settings[$row['k']] = $row['v'];
    }

    $artStmt = $pdo->query(
        'SELECT id, wall, image_url, link_url, u_center, v_center, u_half, v_half, sort_order
         FROM wall_artworks ORDER BY sort_order ASC, id ASC'
    );
    $artworks = $artStmt->fetchAll();

    foreach ($artworks as &$a) {
        $a['id'] = (int) $a['id'];
        $a['u_center'] = (float) $a['u_center'];
        $a['v_center'] = (float) $a['v_center'];
        $a['u_half'] = (float) $a['u_half'];
        $a['v_half'] = (float) $a['v_half'];
        $a['sort_order'] = (int) $a['sort_order'];
    }
    unset($a);

    $rx = isset($settings['room_half_rx']) ? (float) $settings['room_half_rx'] : 2.5;
    $ry = isset($settings['room_half_ry']) ? (float) $settings['room_half_ry'] : 1.8;
    $rz = isset($settings['room_half_rz']) ? (float) $settings['room_half_rz'] : 3.0;
    $rot = isset($settings['rotation_speed']) ? (float) $settings['rotation_speed'] : 0.006;
    $fov = isset($settings['camera_fov_deg']) ? (float) $settings['camera_fov_deg'] : 72.0;
    $iw = isset($settings['render_internal_w']) ? (int) $settings['render_internal_w'] : 320;
    $ih = isset($settings['render_internal_h']) ? (int) $settings['render_internal_h'] : 240;

    $config = [
        'room' => ['halfRx' => $rx, 'halfRy' => $ry, 'halfRz' => $rz],
        'rotationSpeed' => $rot,
        'cameraFovDeg' => $fov,
        'internalResolution' => ['w' => $iw, 'h' => $ih],
        'artworks' => $artworks,
    ];
} catch (Throwable $e) {
    $error = $e->getMessage();
}
?>
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>room.db</title>
  <style>
    html, body { margin: 0; height: 100%; background: #000; overflow: hidden; }
    #wrap { position: fixed; inset: 0; display: grid; place-items: center; background: #000; }
    canvas {
      display: block;
      width: min(100vw, calc(100vh * 4 / 3));
      height: min(100vh, calc(100vw * 3 / 4));
      image-rendering: pixelated;
      image-rendering: crisp-edges;
      cursor: crosshair;
      box-shadow: 0 0 0 2px #222;
    }
    #err {
      color: #f66;
      font: 14px/1.4 system-ui, sans-serif;
      max-width: 42rem;
      padding: 1rem;
      white-space: pre-wrap;
    }
  </style>
</head>
<body>
<?php if ($error !== null): ?>
  <div id="err">Database error (create and seed the SQLite file per SETUP.md): <?php echo htmlspecialchars($error, ENT_QUOTES, 'UTF-8'); ?></div>
<?php else: ?>
  <div id="wrap">
    <canvas id="c" width="<?php echo (int) $config['internalResolution']['w']; ?>" height="<?php echo (int) $config['internalResolution']['h']; ?>"></canvas>
  </div>
  <script id="room-config" type="application/json"><?php echo json_encode($config, JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_UNESCAPED_SLASHES); ?></script>
  <script src="room.js" defer></script>
<?php endif; ?>
</body>
</html>
