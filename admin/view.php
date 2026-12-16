<?php
declare(strict_types=1);

// One contact message, with a reply form that emails the sender.

require __DIR__ . '/includes/config.php';
require __DIR__ . '/includes/db.php';
require __DIR__ . '/includes/auth.php';
require __DIR__ . '/includes/SmtpMailer.php';
require_login();

$id = (int) ($_GET['id'] ?? 0);
$message = query('SELECT * FROM contact_messages WHERE id = ?', [$id])->fetch();
if (!$message) {
    message_page(404, 'Message not found', 'It may have been deleted.');
}

$reply = '';
$error = '';
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    csrf_check();
    $reply = is_string($_POST['reply'] ?? null) ? trim(str_replace("\r\n", "\n", $_POST['reply'])) : '';
    if ($reply === '') {
        $error = 'Write a reply first.';
    } else {
        $quoted = '> ' . str_replace("\n", "\n> ", str_replace("\r\n", "\n", $message['message']));
        $sent = false;
        try {
            (new SmtpMailer())->send(
                $message['email'],
                'Re: ' . ($message['subject'] ?: 'Your message to Eternious'),
                "$reply\n\n\nOn " . show_date($message['created_at']) . ", {$message['name']} wrote:\n$quoted"
            );
            $sent = true;
        } catch (Throwable $e) {
            app_log("Reply to message $id failed: " . $e->getMessage());
            // the text stays in the form, so nothing has to be typed again
            $error = 'The reply was not sent: ' . $e->getMessage();
        }
        if ($sent) {
            // a later reply is added below the earlier one
            $history = $message['reply_text'] ? $message['reply_text'] . "\n\n— " . gmdate('j M Y, H:i') . " UTC —\n" . $reply : $reply;
            query("UPDATE contact_messages SET status = 'replied', reply_text = ?, replied_at = NOW() WHERE id = ?", [$history, $id]);
            flash('ok', 'Reply sent to ' . $message['email'] . '.');
            redirect("/admin/view.php?id=$id");
        }
    }
}

if ($message['status'] === 'new') {
    query("UPDATE contact_messages SET status = 'read' WHERE id = ? AND status = 'new'", [$id]);
    $message['status'] = 'read';
}

admin_header($message['subject'] ?: 'Message from ' . $message['name']);
?>
    <p><a href="/admin/">← All messages</a></p>
    <article class="card">
      <p><strong><?= h($message['name']) ?></strong> · <a href="mailto:<?= h($message['email']) ?>"><?= h($message['email']) ?></a> <span class="badge badge--<?= $message['status'] ?>"><?= $message['status'] ?></span></p>
      <p class="muted"><?= show_date($message['created_at']) ?> · IP <?= h($message['ip_address']) ?></p>
      <p class="text"><?= h($message['message']) ?></p>
    </article>
    <?php if ($message['reply_text']): ?>
      <article class="card card--reply">
        <p><strong>Your reply</strong> <span class="muted"><?= show_date($message['replied_at']) ?></span></p>
        <p class="text"><?= h($message['reply_text']) ?></p>
      </article>
    <?php endif ?>
    <form class="card" method="post">
      <?= csrf_field() ?>
      <?php if ($error): ?><p class="alert alert--error" role="alert"><?= h($error) ?></p><?php endif ?>
      <label><?= $message['reply_text'] ? 'Send another reply' : 'Reply' ?> to <?= h($message['email']) ?>
        <textarea name="reply" rows="8" required><?= h($reply) ?></textarea>
      </label>
      <button class="button">Send reply</button>
    </form>
<?php admin_footer();
