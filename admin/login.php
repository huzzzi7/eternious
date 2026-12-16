<?php
declare(strict_types=1);

require __DIR__ . '/includes/config.php';
require __DIR__ . '/includes/db.php';
require __DIR__ . '/includes/auth.php';

if (!empty($_SESSION['admin_id'])) {
    redirect('/admin/');
}

$error = '';
$email = '';
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    csrf_check();
    $email = is_string($_POST['email'] ?? null) ? trim($_POST['email']) : '';
    $password = is_string($_POST['password'] ?? null) ? $_POST['password'] : '';
    if (login_blocked()) {
        $error = 'Too many failed logins. Please wait ' . FAILED_LOGIN_MINUTES . ' minutes.';
    } elseif (attempt_login($email, $password)) {
        redirect('/admin/');
    } else {
        $error = 'Wrong email or password.';
    }
}

admin_header('Log in');
?>
    <form class="card narrow" method="post">
      <?= csrf_field() ?>
      <?php if ($error): ?><p class="alert alert--error" role="alert"><?= h($error) ?></p><?php endif ?>
      <label>Email <input type="email" name="email" value="<?= h($email) ?>" autocomplete="username" required></label>
      <label>Password <input type="password" name="password" autocomplete="current-password" required></label>
      <button class="button">Log in</button>
    </form>
<?php admin_footer();
