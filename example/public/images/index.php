<?php
declare(strict_types=1); require_once dirname(__DIR__) . '/inc/art_upload.php'; session_start(); header('Content-Type: text/html; charset=UTF-8'); header('Cache-Control: no-store, no-cache, must-revalidate'); $host = getenv('DB_HOST') ?: '127.0.0.1'; $name = getenv('DB_NAME') ?: 'room_app'; $user = getenv('DB_USER') ?: 'room'; $pass = getenv('DB_PASS') ?: 'roompass'; $dsn = sprintf('mysql:host=%s;dbname=%s;charset=utf8mb4', $host, $name); $editSecretEnv = getenv('ROOM_IMAGES_EDIT_SECRET'); $editSecretRequired = is_string($editSecretEnv) && $editSecretEnv !== ''; $messages = []; $error = null; $artworks = []; function parse_uv01($v): float { $f = is_numeric($v) ? (float) $v : 0.5; return max(0.0, min(1.0, $f)); } function parse_u_half($v): float { $f = is_numeric($v) ? (float) $v : 0.18; return max(0.001, min(0.49, $f)); } function parse_rotation_deg($v): float { $f = is_numeric($v) ? (float) $v : 0.0; return max(-360.0, min(360.0, $f)); } function images_redirect_relative(string $query): void { $path = strtok($_SERVER['REQUEST_URI'] ?? '/images/', '?'); $q = $query !== '' ? '?' . $query : ''; header('Location: ' . $path . $q, true, 303); exit; } function wall_artworks_select(PDO $pdo): array { $stmt = $pdo->query( 'SELECT id, wall, image_url, link_url, u_center, v_center, u_half, v_half, rotation_deg, sort_order
         FROM wall_artworks ORDER BY sort_order ASC, id ASC' ); return $stmt->fetchAll(PDO::FETCH_ASSOC); } $canEdit = !$editSecretRequired || !empty($_SESSION['images_edit_verified']); if (isset($_GET['lock']) && (string) $_GET['lock'] === '1') { unset($_SESSION['images_edit_verified']); images_redirect_relative(''); } if (isset($_GET['unlocked'])) { $messages[] = 'Editing unlocked for this browser session.'; } if (isset($_GET['saved'])) { $sid = (int) $_GET['saved']; if ($sid > 0) { $messages[] = 'Artwork #' . $sid . ' saved. The preview thumbnail below should match the new file.'; } } if (isset($_GET['deleted'])) { $did = (int) $_GET['deleted']; if ($did > 0) { $messages[] = 'Artwork #' . $did . ' was deleted.'; } } if (isset($_GET['added'])) { $messages[] = 'New artwork row added. Choose an image and click Save on that row.'; } if ($_SERVER['REQUEST_METHOD'] === 'POST') { if (isset($_POST['unlock_editing'])) { $got = (string) ($_POST['edit_secret'] ?? ''); if ($editSecretRequired && hash_equals($editSecretEnv, $got)) { $_SESSION['images_edit_verified'] = true; images_redirect_relative('unlocked=1'); } $error = 'Edit secret does not match ROOM_IMAGES_EDIT_SECRET.'; } elseif ($editSecretRequired && !$canEdit) { $error = 'Unlock editing with the secret first (form at the top).'; } elseif ($error === null && $canEdit) { try { $pdo = new PDO($dsn, $user, $pass, [ PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, ]); if (!empty($_POST['delete']) && is_array($_POST['delete'])) { $pdo->beginTransaction(); $delStmt = $pdo->prepare('SELECT image_url FROM wall_artworks WHERE id = ?'); $delExe = $pdo->prepare('DELETE FROM wall_artworks WHERE id = ?'); $deletedId = 0; foreach (array_keys($_POST['delete']) as $delKey) { $did = (int) $delKey; if ($did < 1) { continue; } $delStmt->execute([$did]); $oldUrl = $delStmt->fetchColumn(); if ($oldUrl !== false) { art_delete_upload_if_local((string) $oldUrl); } $delExe->execute([$did]); $deletedId = $did; } $pdo->commit(); if ($deletedId > 0) { images_redirect_relative('deleted=' . $deletedId); } images_redirect_relative(''); } if (!empty($_POST['add_artwork'])) { $pdo->beginTransaction(); $maxSort = (int) $pdo->query('SELECT COALESCE(MAX(sort_order), 0) FROM wall_artworks')->fetchColumn(); $ins = $pdo->prepare( 'INSERT INTO wall_artworks (wall, image_url, link_url, u_center, v_center, u_half, v_half, rotation_deg, sort_order)
                     VALUES (\'north\', \'\', \'\', 0.5, 0.5, 0.18, 0.22, 0, ?)' ); $ins->execute([$maxSort + 1]); $pdo->commit(); images_redirect_relative('added=1'); } $saveId = isset($_POST['save_artwork_id']) ? (int) $_POST['save_artwork_id'] : 0; if ($saveId >= 1) { $pdo->beginTransaction(); $prevStmt = $pdo->prepare('SELECT image_url FROM wall_artworks WHERE id = ?'); $prevStmt->execute([$saveId]); $prevCol = $prevStmt->fetchColumn(); if ($prevCol === false) { throw new RuntimeException('Artwork #' . $saveId . ' was not found.'); } $prevUrl = (string) $prevCol; $uploaded = art_save_upload_field($_FILES['upload'] ?? null, $saveId, $prevUrl); if ($uploaded !== null) { $imageUrl = $uploaded; } else { $imageUrl = $prevUrl; } $wall = isset($_POST['wall']) ? (string) $_POST['wall'] : 'north'; if (!in_array($wall, ['north', 'south', 'east', 'west', 'floor'], true)) { $wall = 'north'; } $uHalf = parse_u_half($_POST['u_half'] ?? null); $stmt = $pdo->prepare( 'UPDATE wall_artworks SET image_url = :image_url, link_url = :link_url, wall = :wall,
                     u_center = :u_center, v_center = :v_center, u_half = :u_half, v_half = :v_half, rotation_deg = :rotation_deg
                     WHERE id = :id' ); if (strlen((string) $imageUrl) > 512) { throw new RuntimeException('Stored image path exceeds 512 characters.'); } $stmt->execute([ ':image_url' => $imageUrl, ':link_url' => '', ':wall' => $wall, ':u_center' => parse_uv01($_POST['u_center'] ?? null), ':v_center' => parse_uv01($_POST['v_center'] ?? null), ':u_half' => $uHalf, ':v_half' => $uHalf, ':rotation_deg' => parse_rotation_deg($_POST['rotation_deg'] ?? null), ':id' => $saveId, ]); $pdo->commit(); images_redirect_relative('saved=' . $saveId); } } catch (Throwable $e) { if (isset($pdo) && $pdo->inTransaction()) { $pdo->rollBack(); } $error = $e->getMessage(); } } } try { $pdo = new PDO($dsn, $user, $pass, [ PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC, ]); $artworks = wall_artworks_select($pdo); } catch (Throwable $e) { if ($error === null) { $error = $e->getMessage(); } } $surfaces = ['north', 'south', 'east', 'west', 'floor']; function thumb_bust(string $imageUrl): string { if ($imageUrl === '') { return ''; } return '?v=' . rawurlencode(substr(hash('sha256', $imageUrl), 0, 16)); } ?>
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>Wall images</title>
</head>
<body>
  <h1>Room artwork</h1>
  <p>
    Each artwork has its own <strong>Save this artwork</strong> button (upload/replace + placement). Max ~<?php echo (int) round(art_upload_max_bytes() / 1048576); ?> MB per file (JPEG, PNG, GIF, WebP).
    Files go under <code>/uploads/art/</code>. Updates MySQL <code>wall_artworks</code>.
    <a href="../">Back to room</a>
  </p>

  <?php if ($editSecretRequired): ?>
    <?php if (!$canEdit): ?>
      <p><strong>Editing is locked.</strong> Enter <code>ROOM_IMAGES_EDIT_SECRET</code> once to unlock forms in this browser.</p>
      <form method="post" action="">
        <p>
          <label for="edit_secret">Secret</label><br />
          <input type="password" id="edit_secret" name="edit_secret" autocomplete="off" required />
        </p>
        <p><button type="submit" name="unlock_editing" value="1">Unlock editing</button></p>
      </form>
    <?php else: ?>
      <p>Editing unlocked. <a href="?lock=1">Lock editing</a></p>
    <?php endif; ?>
  <?php endif; ?>

  <?php foreach ($messages as $m): ?>
    <p><?php echo htmlspecialchars($m, ENT_QUOTES, 'UTF-8'); ?></p>
  <?php endforeach; ?>
  <?php if ($error !== null): ?>
    <p><?php echo htmlspecialchars($error, ENT_QUOTES, 'UTF-8'); ?></p>
  <?php endif; ?>

  <?php if ($error !== null && $artworks === []): ?>
    <p>Fix the database error above, then reload.</p>
  <?php elseif (!$editSecretRequired || $canEdit): ?>
    <?php foreach ($artworks as $row): ?>
      <?php
 $id = (int) $row['id']; $wall = (string) $row['wall']; $iu = (string) $row['image_url']; $rot = isset($row['rotation_deg']) ? (float) $row['rotation_deg'] : 0.0; $tb = thumb_bust($iu); ?>
      <hr />
      <p><strong>Artwork #<?php echo $id; ?></strong></p>
      <?php if ($iu !== ''): ?>
        <?php $thumbSrc = $iu . $tb; ?>
        <p>Preview<br />
          <img src="<?php echo htmlspecialchars($thumbSrc, ENT_QUOTES, 'UTF-8'); ?>" alt="" width="180" />
        </p>
      <?php else: ?>
        <p><em>No image yet — choose a file and click Save this artwork.</em></p>
      <?php endif; ?>

      <form method="post" action="" enctype="multipart/form-data">
        <p>
          <label for="w<?php echo $id; ?>">Surface</label><br />
          <select id="w<?php echo $id; ?>" name="wall">
            <?php foreach ($surfaces as $w): ?>
              <option value="<?php echo $w; ?>" <?php echo $wall === $w ? ' selected' : ''; ?>><?php echo $w; ?></option>
            <?php endforeach; ?>
          </select>
        </p>
        <p>
          <label for="uc<?php echo $id; ?>">Position U (0–1)</label><br />
          <input type="text" inputmode="decimal" id="uc<?php echo $id; ?>" name="u_center"
            value="<?php echo htmlspecialchars((string) $row['u_center'], ENT_QUOTES, 'UTF-8'); ?>" />
        </p>
        <p>
          <label for="vc<?php echo $id; ?>">Position V (0–1)</label><br />
          <input type="text" inputmode="decimal" id="vc<?php echo $id; ?>" name="v_center"
            value="<?php echo htmlspecialchars((string) $row['v_center'], ENT_QUOTES, 'UTF-8'); ?>" />
        </p>
        <p>
          <label for="uh<?php echo $id; ?>">Half-width (0–1)</label><br />
          <input type="text" inputmode="decimal" id="uh<?php echo $id; ?>" name="u_half"
            value="<?php echo htmlspecialchars((string) $row['u_half'], ENT_QUOTES, 'UTF-8'); ?>" />
        </p>
        <p>
          <label for="rot<?php echo $id; ?>">Rotation (degrees)</label><br />
          <input type="text" inputmode="decimal" id="rot<?php echo $id; ?>" name="rotation_deg"
            value="<?php echo htmlspecialchars((string) $rot, ENT_QUOTES, 'UTF-8'); ?>" />
        </p>
        <p>
          <label for="up<?php echo $id; ?>">Image file</label><br />
          <input type="file" id="up<?php echo $id; ?>" name="upload"
            accept="image/jpeg,image/png,image/gif,image/webp" />
        </p>
        <p><button type="submit" name="save_artwork_id" value="<?php echo $id; ?>">Save this artwork</button></p>
      </form>

      <form method="post" action="" onsubmit="return confirm('Delete artwork #<?php echo $id; ?>?');">
        <p><button type="submit" name="delete[<?php echo $id; ?>]" value="1">Delete this artwork</button></p>
      </form>
    <?php endforeach; ?>

    <form method="post" action="">
      <p><button type="submit" name="add_artwork" value="1">Add empty artwork row</button></p>
    </form>
  <?php endif; ?>
</body>
</html>
