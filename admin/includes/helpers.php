<?php
declare(strict_types=1);

// Small helpers shared by the public API and the admin panel.

function h(?string $text): string
{
    return htmlspecialchars((string) $text, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
}

function site_url(string $path = ''): string
{
    return rtrim(env('SITE_URL', 'https://eternious.com'), '/') . $path;
}

function client_ip(): string
{
    // Not X-Forwarded-For: visitors can fake that header and dodge the rate limits
    return $_SERVER['REMOTE_ADDR'] ?? '0.0.0.0';
}

function valid_email(string $email): bool
{
    return strlen($email) <= 190 && filter_var($email, FILTER_VALIDATE_EMAIL) !== false;
}

/** POST fields from a JSON body or a normal form. Only text values are kept. */
function request_data(): array
{
    $data = $_POST;
    if (str_contains($_SERVER['CONTENT_TYPE'] ?? '', 'application/json')) {
        $data = json_decode((string) file_get_contents('php://input'), true);
    }
    return is_array($data) ? array_map('trim', array_filter($data, 'is_string')) : [];
}

function require_post(): void
{
    if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
        header('Allow: POST');
        respond(405, 'This address only accepts form submissions.');
    }
}

/** Ends the request: JSON for the site's scripts, a small page for a browser without JavaScript. */
function respond(int $status, string $message, array $extra = []): never
{
    if (str_contains($_SERVER['HTTP_ACCEPT'] ?? '', 'application/json')) {
        if (!headers_sent()) {
            http_response_code($status);
            header('Content-Type: application/json; charset=utf-8');
            header('Cache-Control: no-store');
        }
        echo json_encode(['ok' => $status < 400, 'message' => $message] + $extra, JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE);
        exit;
    }
    message_page($status, $status < 400 ? 'Done' : 'That didn’t work', $message);
}

/** A plain standalone page (confirm, unsubscribe, errors). */
function message_page(int $status, string $title, string $message): never
{
    if (!headers_sent()) {
        http_response_code($status);
        header('Content-Type: text/html; charset=utf-8');
        header('Cache-Control: no-store');
        header('X-Robots-Tag: noindex');
        header('Referrer-Policy: no-referrer'); // the address holds a personal token
    }
    ?>
<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="robots" content="noindex">
  <title><?= h($title) ?> — Eternious</title>
  <link rel="icon" href="/favicon.svg" type="image/svg+xml">
  <link rel="stylesheet" href="/admin/admin.css">
</head>
<body class="notice">
  <main class="notice__box">
    <p class="brand">Eternious</p>
    <h1><?= h($title) ?></h1>
    <p><?= h($message) ?></p>
    <p><a class="button" href="/">Go to the website</a></p>
  </main>
</body>
</html>
    <?php
    exit;
}

/** "3 Dec 2026, 14:05 UTC": the database connection runs in UTC */
function show_date(?string $date): string
{
    return $date ? date_create($date)->format('j M Y, H:i') . ' UTC' : '—';
}
