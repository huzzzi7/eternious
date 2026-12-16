<?php
declare(strict_types=1);

// Contact messages, newest first, filterable by status.

require __DIR__ . '/includes/config.php';
require __DIR__ . '/includes/db.php';
require __DIR__ . '/includes/auth.php';
require_login();

const PER_PAGE = 50;

$counts = query('SELECT status, COUNT(*) FROM contact_messages GROUP BY status')->fetchAll(PDO::FETCH_KEY_PAIR);
$filters = ['' => array_sum($counts)];
foreach (['new', 'read', 'replied'] as $status) {
    $filters[$status] = $counts[$status] ?? 0;
}
$filter = $_GET['status'] ?? '';
$filter = is_string($filter) && isset($filters[$filter]) ? $filter : '';
$pages = max(1, (int) ceil($filters[$filter] / PER_PAGE));
$page = min($pages, max(1, (int) ($_GET['page'] ?? 1)));

$messages = query(
    'SELECT id, name, email, subject, LEFT(message, 160) AS preview, status, created_at FROM contact_messages'
    . ($filter ? ' WHERE status = ?' : '')
    . ' ORDER BY created_at DESC, id DESC LIMIT ' . PER_PAGE . ' OFFSET ' . ($page - 1) * PER_PAGE,
    $filter ? [$filter] : []
)->fetchAll();

admin_header('Messages');
?>
    <nav class="filters" aria-label="Filter messages">
      <?php foreach ($filters as $status => $count): ?>
        <a href="/admin/<?= $status ? "?status=$status" : '' ?>"<?= $status === $filter ? ' aria-current="true"' : '' ?>><?= $status ? ucfirst($status) : 'All' ?> <span><?= $count ?></span></a>
      <?php endforeach ?>
    </nav>
    <?php if (!$messages): ?><p class="card">No messages here yet.</p><?php endif ?>
    <ul class="list">
      <?php foreach ($messages as $m): ?>
        <li>
          <a class="card row" href="/admin/view.php?id=<?= $m['id'] ?>">
            <span class="row__main">
              <strong><?= h($m['name']) ?></strong> <span class="muted"><?= h($m['email']) ?></span>
              <span class="row__text"><?= h($m['subject'] ? $m['subject'] . ' — ' . $m['preview'] : $m['preview']) ?></span>
            </span>
            <span class="row__side"><span class="badge badge--<?= $m['status'] ?>"><?= $m['status'] ?></span> <span class="muted"><?= show_date($m['created_at']) ?></span></span>
          </a>
        </li>
      <?php endforeach ?>
    </ul>
    <?php if ($pages > 1): ?>
      <nav class="filters" aria-label="Pages">
        <?php for ($i = 1; $i <= $pages; $i++): ?><a href="?status=<?= $filter ?>&amp;page=<?= $i ?>"<?= $i === $page ? ' aria-current="true"' : '' ?>><?= $i ?></a><?php endfor ?>
      </nav>
    <?php endif ?>
<?php admin_footer();
