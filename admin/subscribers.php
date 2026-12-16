<?php
declare(strict_types=1);

// Newsletter list with the state of each address.

require __DIR__ . '/includes/config.php';
require __DIR__ . '/includes/db.php';
require __DIR__ . '/includes/auth.php';
require_login();

const MAX_ROWS = 500;

$counts = query('SELECT status, COUNT(*) FROM newsletter_subscribers GROUP BY status')->fetchAll(PDO::FETCH_KEY_PAIR);
$total = array_sum($counts);
$subscribers = query('SELECT email, status, created_at, confirmed_at FROM newsletter_subscribers ORDER BY created_at DESC, id DESC LIMIT ' . MAX_ROWS)->fetchAll();

admin_header('Subscribers');
?>
    <p><?= $counts['confirmed'] ?? 0 ?> confirmed · <?= $counts['pending'] ?? 0 ?> waiting to confirm · <?= $counts['unsubscribed'] ?? 0 ?> unsubscribed<?= $total > MAX_ROWS ? ' · showing the latest ' . MAX_ROWS : '' ?></p>
    <?php if (!$subscribers): ?><p class="card">No signups yet.</p><?php endif ?>
    <ul class="list">
      <?php foreach ($subscribers as $s): ?>
        <li class="card row">
          <span class="row__main"><strong><?= h($s['email']) ?></strong></span>
          <span class="row__side"><span class="badge badge--<?= $s['status'] ?>"><?= $s['status'] ?></span>
            <span class="muted"><?= $s['status'] === 'confirmed' ? 'Confirmed ' . show_date($s['confirmed_at']) : 'Signed up ' . show_date($s['created_at']) ?></span></span>
        </li>
      <?php endforeach ?>
    </ul>
<?php admin_footer();
