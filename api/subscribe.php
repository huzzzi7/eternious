<?php
declare(strict_types=1);

// Newsletter signup, step 1: stores the address as pending and emails a confirmation link.

require __DIR__ . '/../admin/includes/config.php';
require __DIR__ . '/../admin/includes/db.php';
require __DIR__ . '/../admin/includes/SmtpMailer.php';

// Without a limit, anyone could use this form to send emails to strangers from the site's Gmail
const MAX_PER_HOUR = 5; // per IP address
const CHECK_INBOX = 'Almost there: check your inbox and click the link to confirm.';

require_post();
$data = request_data();

if (($data['website'] ?? '') !== '') { // honeypot, see contact.php
    respond(200, CHECK_INBOX);
}

$email = mb_strtolower($data['email'] ?? '');
if (!valid_email($email)) {
    $error = 'Please enter a valid email address, like name@company.com.';
    respond(422, $error, ['errors' => ['email' => $error]]);
}

// Same answer as for a new address, so the form doesn't reveal who is subscribed
if (query('SELECT status FROM newsletter_subscribers WHERE email = ?', [$email])->fetchColumn() === 'confirmed') {
    respond(200, CHECK_INBOX);
}

$recent = query(
    'SELECT COUNT(*) FROM newsletter_subscribers WHERE ip_address = ? AND created_at > NOW() - INTERVAL 1 HOUR',
    [client_ip()]
)->fetchColumn();
if ($recent >= MAX_PER_HOUR) {
    respond(429, 'Too many signups from your connection. Please try again in an hour.');
}
$justSent = query(
    "SELECT COUNT(*) FROM newsletter_subscribers WHERE email = ? AND status = 'pending' AND created_at > NOW() - INTERVAL 2 MINUTE",
    [$email]
)->fetchColumn();
if ($justSent) {
    respond(200, CHECK_INBOX);
}

$token = bin2hex(random_bytes(32));
$link = site_url("/api/confirm.php?token=$token");

// Saved only if the email goes out: a pending row nobody can confirm is useless
db()->beginTransaction();
try {
    query(
        "INSERT INTO newsletter_subscribers (email, status, confirm_token, unsubscribe_token, ip_address)
         VALUES (?, 'pending', ?, ?, ?)
         ON DUPLICATE KEY UPDATE status = 'pending', confirm_token = VALUES(confirm_token),
           ip_address = VALUES(ip_address), created_at = NOW(), confirmed_at = NULL",
        [$email, $token, bin2hex(random_bytes(32)), client_ip()]
    );
    (new SmtpMailer())->send(
        $email,
        'Please confirm your subscription',
        "Hi,\n\nPlease confirm that you want the Eternious newsletter:\n$link\n\nIf you didn't ask for this, ignore this email and you won't hear from us.\n\nEternious",
        '<p>Hi,</p><p>Please confirm that you want the Eternious newsletter:</p>'
            . '<p><a href="' . h($link) . '" style="display:inline-block;padding:12px 20px;background:#c1121f;color:#fafaf9;text-decoration:none">Confirm my subscription</a></p>'
            . '<p>If you didn’t ask for this, ignore this email and you won’t hear from us.</p><p>Eternious</p>'
    );
    db()->commit();
} catch (Throwable $e) {
    db()->rollBack();
    app_log('Newsletter confirmation email failed: ' . $e->getMessage());
    respond(500, 'We couldn’t send the confirmation email. Please try again in a few minutes.');
}

respond(200, CHECK_INBOX);
