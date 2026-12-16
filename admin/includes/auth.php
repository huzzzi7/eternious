<?php
declare(strict_types=1);

// Admin sessions, login and CSRF protection. Loading this file starts the session.

const MAX_FAILED_LOGINS = 8;      // per IP address…
const FAILED_LOGIN_MINUTES = 15;  // …in this many minutes

session_name('eternious_admin');
session_set_cookie_params([
    'lifetime' => 0,
    'path' => '/admin/',
    'secure' => !is_local(),
    'httponly' => true,
    'samesite' => 'Lax', // Lax, so the link in a notification email opens without a second login
]);
ini_set('session.use_strict_mode', '1');
session_start();

header('Cache-Control: no-store');
header('X-Robots-Tag: noindex, nofollow');
header('X-Frame-Options: DENY');
header('X-Content-Type-Options: nosniff');
header('Referrer-Policy: same-origin');
header("Content-Security-Policy: default-src 'self'; img-src 'self' https: data:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");

function login_blocked(): bool
{
    $failed = query(
        'SELECT COUNT(*) FROM login_attempts WHERE ip_address = ? AND attempted_at > NOW() - INTERVAL ' . FAILED_LOGIN_MINUTES . ' MINUTE',
        [client_ip()]
    )->fetchColumn();
    return $failed >= MAX_FAILED_LOGINS;
}

function attempt_login(string $email, string $password): bool
{
    $user = query('SELECT id, email, password_hash FROM admin_users WHERE email = ?', [$email])->fetch();
    // an unknown email still runs a hash check, so the response time doesn't reveal which emails exist
    $hash = $user['password_hash'] ?? password_hash('no such user', PASSWORD_DEFAULT);
    if (!password_verify($password, $hash) || !$user) {
        query('INSERT INTO login_attempts (ip_address) VALUES (?)', [client_ip()]);
        query('DELETE FROM login_attempts WHERE attempted_at < NOW() - INTERVAL 1 DAY');
        return false;
    }
    session_regenerate_id(true);
    $_SESSION = ['admin_id' => $user['id'], 'admin_email' => $user['email']];
    query('DELETE FROM login_attempts WHERE ip_address = ?', [client_ip()]);
    return true;
}

function require_login(): void
{
    if (empty($_SESSION['admin_id'])) {
        redirect('/admin/login.php');
    }
}

function logout(): void
{
    $_SESSION = [];
    setcookie(session_name(), '', ['expires' => 1, 'path' => '/admin/', 'secure' => !is_local(), 'httponly' => true, 'samesite' => 'Lax']);
    session_destroy();
}

function csrf_token(): string
{
    return $_SESSION['csrf'] ??= bin2hex(random_bytes(32));
}

function csrf_field(): string
{
    return '<input type="hidden" name="csrf" value="' . csrf_token() . '">';
}

/** Call at the start of every form POST */
function csrf_check(): void
{
    $sent = $_POST['csrf'] ?? '';
    if (!is_string($sent) || !hash_equals(csrf_token(), $sent)) {
        message_page(403, 'Please try again', 'Your session expired, so nothing was sent or saved. Go back, reload the page and try again.');
    }
}

function redirect(string $to): never
{
    header("Location: $to", true, 303);
    exit;
}

/** A one-time message shown on the next page */
function flash(string $type, string $message): void
{
    $_SESSION['flash'] = [$type, $message];
}

function admin_header(string $title): void
{
    $current = basename($_SERVER['SCRIPT_NAME'] ?? '');
    $links = ['index.php' => 'Messages', 'subscribers.php' => 'Subscribers', 'newsletter.php' => 'Newsletter'];
    [$type, $message] = $_SESSION['flash'] ?? [null, null];
    unset($_SESSION['flash']);
    ?>
<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="robots" content="noindex, nofollow">
  <title><?= h($title) ?> — Eternious admin</title>
  <link rel="icon" href="/favicon.svg" type="image/svg+xml">
  <link rel="stylesheet" href="/admin/admin.css">
</head>
<body>
<?php if (!empty($_SESSION['admin_id'])): ?>
  <header class="bar">
    <p class="brand">Eternious</p>
    <nav aria-label="Admin">
      <?php foreach ($links as $file => $label): ?>
        <a href="/admin/<?= $file === 'index.php' ? '' : $file ?>"<?= $current === $file || ($current === 'view.php' && $file === 'index.php') ? ' aria-current="page"' : '' ?>><?= $label ?></a>
      <?php endforeach ?>
    </nav>
    <form method="post" action="/admin/logout.php"><?= csrf_field() ?><button class="link">Log out</button></form>
  </header>
<?php endif ?>
  <main class="page">
    <h1><?= h($title) ?></h1>
    <?php if ($message): ?><p class="alert alert--<?= h($type) ?>" role="status"><?= h($message) ?></p><?php endif ?>
    <?php
}

function admin_footer(): void
{
    echo "  </main>\n</body>\n</html>\n";
}
