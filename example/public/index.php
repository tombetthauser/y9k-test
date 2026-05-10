<?php
declare(strict_types=1);

header('Content-Type: text/html; charset=UTF-8');

$host = getenv('DB_HOST') ?: '127.0.0.1';
$name = getenv('DB_NAME') ?: 'room_app';
$user = getenv('DB_USER') ?: 'room';
$pass = getenv('DB_PASS') ?: 'roompass';

$dsn = sprintf('mysql:host=%s;dbname=%s;charset=utf8mb4', $host, $name);

$error = null;
$artworksPayload = null;

try {
    $pdo = new PDO($dsn, $user, $pass, [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
    ]);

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

    $artworksPayload = ['artworks' => $artworks];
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
  <div id="err">Database error (expected until MySQL is up): <?php echo htmlspecialchars($error, ENT_QUOTES, 'UTF-8'); ?></div>
<?php else: ?>
  <div id="wrap">
    <?php
    /** Must match SCENE.internalResolution in public/room.js */
    $cw = 320;
    $ch = 240;
    ?>
    <canvas id="c" width="<?php echo $cw; ?>" height="<?php echo $ch; ?>"></canvas>
  </div>
  <script id="room-config" type="application/json"><?php echo json_encode($artworksPayload, JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_UNESCAPED_SLASHES); ?></script>
  <script src="room.js" defer></script>
<?php endif; ?>
</body>
</html>
