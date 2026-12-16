<?php
declare(strict_types=1);

// Newsletter signup, step 2: the link from the confirmation email.

require __DIR__ . '/../admin/includes/config.php';
require __DIR__ . '/../admin/includes/db.php';

$token = $_GET['token'] ?? '';
$subscriber = is_string($token) && preg_match('/^[a-f0-9]{64}$/', $token)
    ? query('SELECT id, status FROM newsletter_subscribers WHERE confirm_token = ?', [$token])->fetch()
    : false;

// an old confirmation link must not bring back someone who has unsubscribed
if (!$subscriber || $subscriber['status'] === 'unsubscribed') {
    message_page(404, 'This link doesn’t work', 'It may be old or incomplete. Sign up again on the website to get a new one.');
}
// "confirmed" also ends here with a success page, because people click links twice
query("UPDATE newsletter_subscribers SET status = 'confirmed', confirmed_at = NOW() WHERE id = ? AND status = 'pending'", [$subscriber['id']]);
message_page(200, 'You’re subscribed', 'Thanks for confirming. Every newsletter has an unsubscribe link, so you can leave at any time.');
