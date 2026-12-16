<?php
declare(strict_types=1);

// Write, preview and send a newsletter to confirmed subscribers.

require __DIR__ . '/includes/config.php';
require __DIR__ . '/includes/db.php';
require __DIR__ . '/includes/auth.php';
require __DIR__ . '/includes/SmtpMailer.php';
require_login();

const MAX_PER_RUN = 80;          // Gmail allows about 500 a day, shared with replies and notifications
const MAX_PER_DAY = 400;
const PAUSE_MICROSECONDS = 500000;
const MAX_FAILURES_IN_A_ROW = 3; // then stop: the login or the server is the problem, not the address

/** Confirmed subscribers who haven't had this subject in the last 7 days, so a second run continues where the first stopped */
function recipients(string $subject, int $limit): array
{
    return query(
        "SELECT s.id, s.email, s.unsubscribe_token FROM newsletter_subscribers s
         WHERE s.status = 'confirmed' AND NOT EXISTS (
           SELECT 1 FROM newsletter_sends n WHERE n.subscriber_id = s.id AND n.subject = ?
             AND n.status = 'sent' AND n.sent_at > NOW() - INTERVAL 7 DAY)
         ORDER BY s.id LIMIT $limit",
        [$subject]
    )->fetchAll();
}

function newsletter_html(string $body, string $unsubscribeUrl): string
{
    return '<div style="max-width:600px;margin:0 auto;font-family:Arial,sans-serif;font-size:16px;line-height:1.6">' . $body
        . '<hr style="margin:32px 0 16px;border:0;border-top:1px solid #ccc">'
        . '<p style="font-size:13px;color:#555">You get this because you signed up at eternious.com. <a href="' . h($unsubscribeUrl) . '">Unsubscribe</a></p></div>';
}

/** Readable text version of the HTML body; links keep their address */
function newsletter_text(string $body, string $unsubscribeUrl): string
{
    $text = preg_replace('/<a\b[^>]*href=(["\'])(.*?)\1[^>]*>(.*?)<\/a>/is', '$3 ($2)', $body);
    $text = preg_replace('/<(br|\/p|\/h[1-6]|\/li|\/div)\b[^>]*>/i', "\n", $text);
    $text = html_entity_decode(strip_tags($text), ENT_QUOTES | ENT_HTML5, 'UTF-8');
    return trim(preg_replace("/\n{3,}/", "\n\n", $text)) . "\n\n--\nUnsubscribe: $unsubscribeUrl";
}

/** @return array{sent:int, failed:int, stopped:bool} */
function send_newsletter(string $subject, string $body, int $limit): array
{
    $mailer = new SmtpMailer();
    $sent = $failed = $inARow = 0;
    foreach (recipients($subject, $limit) as $i => $subscriber) {
        if ($i > 0) {
            usleep(PAUSE_MICROSECONDS);
        }
        $url = site_url('/api/unsubscribe.php?token=' . $subscriber['unsubscribe_token']);
        $error = null;
        try {
            $mailer->send($subscriber['email'], $subject, newsletter_text($body, $url), newsletter_html($body, $url), null, [
                'List-Unsubscribe' => "<$url>",
                'List-Unsubscribe-Post' => 'List-Unsubscribe=One-Click',
            ]);
        } catch (Throwable $e) {
            $error = mb_substr($e->getMessage(), 0, 500);
        }
        query(
            'INSERT INTO newsletter_sends (subscriber_id, subject, status, error_message) VALUES (?, ?, ?, ?)',
            [$subscriber['id'], $subject, $error === null ? 'sent' : 'failed', $error]
        );
        if ($error === null) {
            $sent++;
            $inARow = 0;
        } else {
            $failed++;
            $inARow++;
        }
        if ($inARow >= MAX_FAILURES_IN_A_ROW) {
            return ['sent' => $sent, 'failed' => $failed, 'stopped' => true];
        }
    }
    return ['sent' => $sent, 'failed' => $failed, 'stopped' => false];
}

$subject = '';
$body = '';
$error = '';
$action = '';
$preview = false;
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    csrf_check();
    $subject = is_string($_POST['subject'] ?? null) ? trim($_POST['subject']) : '';
    $body = is_string($_POST['body'] ?? null) ? trim($_POST['body']) : '';
    $action = $_POST['action'] ?? '';
    if ($subject === '' || $body === '') {
        $error = 'Fill in the subject and the body.';
    } elseif (mb_strlen($subject) > 200) {
        $error = 'Keep the subject under 200 characters.';
    } else {
        $preview = $action !== 'edit';
    }
}

$confirmed = (int) query("SELECT COUNT(*) FROM newsletter_subscribers WHERE status = 'confirmed'")->fetchColumn();
$today = (int) query("SELECT COUNT(*) FROM newsletter_sends WHERE status = 'sent' AND sent_at > NOW() - INTERVAL 1 DAY")->fetchColumn();
$allowed = max(0, min(MAX_PER_RUN, MAX_PER_DAY - $today));
$waiting = $preview ? count(recipients($subject, 100000)) : 0;
$now = min($waiting, $allowed);

if ($preview && $action === 'send') {
    if (($_POST['confirm'] ?? '') !== 'yes') {
        $error = 'Tick the box to confirm before sending.';
    } elseif ($now === 0) {
        $error = 'There is nobody to send this to right now.';
    } elseif (!query("SELECT GET_LOCK('eternious_newsletter', 0)")->fetchColumn()) {
        $error = 'A newsletter is already being sent. Wait for it to finish.';
    } else {
        // keep going if the browser or the CDN gives up waiting; every result is in the log below
        ignore_user_abort(true);
        set_time_limit(350);
        session_write_close(); // other admin pages stay usable during the run
        $result = send_newsletter($subject, $body, $now);
        query("SELECT RELEASE_LOCK('eternious_newsletter')");
        session_start();
        $left = $waiting - $result['sent'];
        flash(
            $result['failed'] ? 'error' : 'ok',
            "Sent: {$result['sent']}. Failed: {$result['failed']}."
            . ($result['stopped'] ? ' Stopped early because ' . MAX_FAILURES_IN_A_ROW . ' in a row failed.' : '')
            . ($left > 0 ? " Still waiting: $left. Send the same subject again to continue." : '')
        );
        redirect('/admin/newsletter.php');
    }
}

$log = query(
    'SELECT n.subject, n.status, n.error_message, n.sent_at, s.email FROM newsletter_sends n
     JOIN newsletter_subscribers s ON s.id = n.subscriber_id ORDER BY n.id DESC LIMIT 100'
)->fetchAll();

admin_header('Newsletter');
?>
    <p><?= $confirmed ?> confirmed subscriber<?= $confirmed === 1 ? '' : 's' ?> · <?= $today ?> newsletter emails sent in the last 24 hours</p>
    <?php if ($confirmed > MAX_PER_RUN): ?>
      <p class="alert alert--warn">You have <?= $confirmed ?> confirmed subscribers, but one run sends at most <?= MAX_PER_RUN ?> emails to stay under Gmail’s daily limit. Send the same subject again to reach the rest; nobody gets it twice.</p>
    <?php endif ?>
    <?php if ($error): ?><p class="alert alert--error" role="alert"><?= h($error) ?></p><?php endif ?>

    <?php if ($preview): ?>
      <section class="card">
        <h2>Preview</h2>
        <p><strong>Subject:</strong> <?= h($subject) ?></p>
        <iframe class="preview" title="Newsletter preview" sandbox srcdoc="<?= h(newsletter_html($body, '#')) ?>"></iframe>
        <form method="post">
          <?= csrf_field() ?>
          <input type="hidden" name="subject" value="<?= h($subject) ?>">
          <input type="hidden" name="body" value="<?= h($body) ?>">
          <p class="alert alert--warn">This sends to <strong><?= $now ?></strong> of <?= $confirmed ?> confirmed subscribers now.<?php
            if ($waiting < $confirmed) { echo ' ' . ($confirmed - $waiting) . ' already got this subject in the last 7 days.'; }
            if ($waiting > $now) { echo ' ' . ($waiting - $now) . ' will have to wait for another run.'; } ?></p>
          <?php if ($now > 0): ?>
            <label class="check"><input type="checkbox" name="confirm" value="yes"> Yes, send it to <?= $now ?> <?= $now === 1 ? 'person' : 'people' ?></label>
          <?php endif ?>
          <div class="actions">
            <?php if ($now > 0): ?><button class="button" name="action" value="send">Send newsletter</button><?php endif ?>
            <button class="button button--quiet" name="action" value="edit">Back to editing</button>
          </div>
          <p class="muted">Sending takes about a second per person. Keep this page open until it finishes.</p>
        </form>
      </section>
    <?php else: ?>
      <form class="card" method="post">
        <?= csrf_field() ?>
        <label>Subject <input name="subject" maxlength="200" value="<?= h($subject) ?>" required></label>
        <label>Body (HTML) <textarea name="body" rows="14" class="code" required placeholder="&lt;p&gt;Hi,&lt;/p&gt;"><?= h($body) ?></textarea></label>
        <p class="muted">The unsubscribe link is added to the end of every email.</p>
        <button class="button" name="action" value="preview">Preview</button>
      </form>
    <?php endif ?>

    <h2>Last 100 emails</h2>
    <?php if (!$log): ?><p class="card">Nothing sent yet.</p><?php endif ?>
    <ul class="list">
      <?php foreach ($log as $row): ?>
        <li class="card row">
          <span class="row__main"><strong><?= h($row['email']) ?></strong> <span class="row__text"><?= h($row['subject']) ?></span>
            <?php if ($row['error_message']): ?><span class="row__error"><?= h($row['error_message']) ?></span><?php endif ?></span>
          <span class="row__side"><span class="badge badge--<?= $row['status'] ?>"><?= $row['status'] ?></span> <span class="muted"><?= show_date($row['sent_at']) ?></span></span>
        </li>
      <?php endforeach ?>
    </ul>
<?php admin_footer();
