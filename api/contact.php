<?php
declare(strict_types=1);

// Contact form: validates, stores the message, then tells the admin by email.

require __DIR__ . '/../admin/includes/config.php';
require __DIR__ . '/../admin/includes/db.php';
require __DIR__ . '/../admin/includes/SmtpMailer.php';

const MAX_PER_HOUR = 5; // per IP address
const THANKS = "Thanks, your message is in. I’ll reply by email.";

require_post();
$data = request_data();

// "website" is hidden from people; only bots fill it in. Pretend it worked.
if (($data['website'] ?? '') !== '') {
    respond(200, THANKS);
}

$name = $data['name'] ?? '';
$email = $data['email'] ?? '';
$subject = $data['subject'] ?? '';
$message = $data['message'] ?? '';

$errors = [];
if ($name === '' || mb_strlen($name) > 120) {
    $errors['name'] = $name === '' ? 'Please enter your name.' : 'Please use a shorter name.';
}
if (!valid_email($email)) {
    $errors['email'] = 'Please enter a valid email address, like name@company.com.';
}
if ($message === '' || mb_strlen($message) > 10000) {
    $errors['message'] = $message === '' ? 'Please describe your project.' : 'Please keep your message under 10,000 characters.';
}
if ($errors) {
    respond(422, implode(' ', $errors), ['errors' => $errors]);
}

$recent = query(
    'SELECT COUNT(*) FROM contact_messages WHERE ip_address = ? AND created_at > NOW() - INTERVAL 1 HOUR',
    [client_ip()]
)->fetchColumn();
if ($recent >= MAX_PER_HOUR) {
    respond(429, 'You’ve sent several messages in the last hour. Please try again later or email me directly.');
}

query(
    'INSERT INTO contact_messages (name, email, subject, message, ip_address) VALUES (?, ?, ?, ?, ?)',
    [$name, $email, $subject === '' ? null : mb_substr($subject, 0, 200), $message, client_ip()]
);
$id = db()->lastInsertId();

// The message is already stored, so a mail problem is logged and the visitor still sees success.
// ADMIN_NOTIFY_EMAIL may list several addresses, comma-separated; each gets its own copy.
$notify = array_filter(array_map('trim', explode(',', env('ADMIN_NOTIFY_EMAIL', env('SMTP_USER')))));
foreach ($notify as $to) {
    try {
        (new SmtpMailer())->send(
            $to,
            "New message from $name" . ($subject === '' ? '' : ": $subject"),
            "Name: $name\nEmail: $email\n" . ($subject === '' ? '' : "Subject: $subject\n") . "\n$message\n\nRead and reply: " . site_url("/admin/view.php?id=$id"),
            null,
            $email
        );
    } catch (Throwable $e) {
        app_log("Contact message $id was stored, but the notification to $to failed: " . $e->getMessage());
    }
}

respond(200, THANKS);
