<?php
declare(strict_types=1);

// One-click unsubscribe from the link in every newsletter. Mail apps that show their own
// "Unsubscribe" button send a POST to the same address (List-Unsubscribe-Post header).

require __DIR__ . '/../admin/includes/config.php';
require __DIR__ . '/../admin/includes/db.php';

$token = $_GET['token'] ?? '';
$id = is_string($token) && preg_match('/^[a-f0-9]{64}$/', $token)
    ? query('SELECT id FROM newsletter_subscribers WHERE unsubscribe_token = ?', [$token])->fetchColumn()
    : false;

if (!$id) {
    message_page(404, 'This link doesn’t work', 'It may be incomplete. Please use the unsubscribe link from the latest newsletter, or reply to it and we’ll remove you.');
}
query("UPDATE newsletter_subscribers SET status = 'unsubscribed' WHERE id = ?", [$id]);
message_page(200, 'You’re unsubscribed', 'You won’t get any more newsletters from us. If this was a mistake, you can sign up again on the website.');
