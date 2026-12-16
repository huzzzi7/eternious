<?php
declare(strict_types=1);

/**
 * Small SMTP client: STARTTLS + AUTH LOGIN, made for Gmail with an App Password.
 * No Composer or PHPMailer on purpose: the hosting plan has no SSH to install packages.
 * Throws RuntimeException on any failure. One instance reuses its connection, so a newsletter
 * run logs in once instead of once per email.
 */
final class SmtpMailer
{
    private const TIMEOUT = 15; // seconds

    /** @var resource|null */
    private $socket = null;

    public function __destruct()
    {
        $this->close();
    }

    /**
     * @param string|null $html    HTML version; the plain text is always sent too
     * @param array<string,string> $headers extra headers, e.g. List-Unsubscribe
     */
    public function send(string $to, string $subject, string $text, ?string $html = null, ?string $replyTo = null, array $headers = []): void
    {
        foreach (array_filter([$to, $replyTo]) as $address) {
            if (filter_var($address, FILTER_VALIDATE_EMAIL) === false) {
                throw new RuntimeException('Invalid email address');
            }
        }
        try {
            $this->connect();
            $this->command('MAIL FROM:<' . env('SMTP_USER') . '>', 250);
            $this->command("RCPT TO:<$to>", 250);
            $this->command('DATA', 354);
            $this->command($this->message($to, $subject, $text, $html, $replyTo, $headers) . "\r\n.", 250);
        } catch (RuntimeException $e) {
            $this->close(); // the next send starts with a clean connection
            throw $e;
        }
    }

    private function connect(): void
    {
        if ($this->socket) {
            return;
        }
        if (env('SMTP_USER') === '' || env('SMTP_PASS') === '') {
            throw new RuntimeException('SMTP_USER or SMTP_PASS is missing from the .env file');
        }
        $host = env('SMTP_HOST', 'smtp.hostinger.com');
        $socket = @fsockopen($host, (int) env('SMTP_PORT', '587'), $code, $error, self::TIMEOUT);
        if (!$socket) {
            throw new RuntimeException("Could not connect to $host: $error");
        }
        $this->socket = $socket;
        stream_set_timeout($socket, self::TIMEOUT);

        $name = parse_url(site_url(), PHP_URL_HOST) ?: 'localhost';
        $this->expect(220);
        $this->command("EHLO $name", 250);
        $this->command('STARTTLS', 220);

        // the certificate is checked against the mail server's name, so the password can't be intercepted
        stream_context_set_option($socket, 'ssl', 'peer_name', $host);
        stream_context_set_option($socket, 'ssl', 'verify_peer', true);
        stream_context_set_option($socket, 'ssl', 'verify_peer_name', true);
        if (env('SMTP_CAFILE') !== '') { // only for a local test mail server with its own certificate
            stream_context_set_option($socket, 'ssl', 'cafile', env('SMTP_CAFILE'));
        }
        $tls = STREAM_CRYPTO_METHOD_TLSv1_2_CLIENT | STREAM_CRYPTO_METHOD_TLSv1_3_CLIENT;
        if (@stream_socket_enable_crypto($socket, true, $tls) !== true) {
            throw new RuntimeException("Could not start an encrypted connection to $host");
        }

        $this->command("EHLO $name", 250);
        $this->command('AUTH LOGIN', 334);
        $this->command(base64_encode(env('SMTP_USER')), 334, 'login name');
        // Google shows App Passwords with spaces; they aren't part of the password
        $this->command(base64_encode(str_replace(' ', '', env('SMTP_PASS'))), 235, 'login');
    }

    private function message(string $to, string $subject, string $text, ?string $html, ?string $replyTo, array $headers): string
    {
        $from = env('SMTP_USER');
        $lines = [
            'Date: ' . gmdate('D, d M Y H:i:s') . ' +0000',
            'Message-ID: <' . bin2hex(random_bytes(16)) . '@' . substr(strrchr($from, '@') ?: '@localhost', 1) . '>',
            'From: ' . $this->encode('"' . str_replace('"', '', env('SMTP_FROM_NAME', 'Eternious')) . '"') . " <$from>",
            "To: <$to>",
            'Subject: ' . $this->encode($subject),
            'MIME-Version: 1.0',
        ];
        if ($replyTo) {
            $lines[] = "Reply-To: <$replyTo>";
        }
        foreach ($headers as $name => $value) {
            $lines[] = $name . ': ' . $this->oneLine($value);
        }
        if ($html === null) {
            $lines[] = $this->part('text/plain', $text);
        } else {
            $boundary = 'b' . bin2hex(random_bytes(12));
            $lines[] = "Content-Type: multipart/alternative; boundary=\"$boundary\"";
            $lines[] = '';
            $lines[] = "--$boundary";
            $lines[] = $this->part('text/plain', $text);
            $lines[] = "--$boundary";
            $lines[] = $this->part('text/html', $html);
            $lines[] = "--$boundary--";
        }
        return implode("\r\n", $lines);
    }

    /** base64 keeps lines short and can't contain a lone "." that would end the message early */
    private function part(string $type, string $content): string
    {
        return "Content-Type: $type; charset=utf-8\r\nContent-Transfer-Encoding: base64\r\n\r\n"
            . rtrim(chunk_split(base64_encode($content), 76, "\r\n"));
    }

    /** Removes line breaks, so form input can't add its own headers */
    private function oneLine(string $value): string
    {
        return trim(preg_replace('/[\r\n\x00]+/', ' ', $value));
    }

    private function encode(string $value): string
    {
        return mb_encode_mimeheader($this->oneLine($value), 'UTF-8', 'B', "\r\n");
    }

    /** $label replaces the command in errors, so login details never reach the log */
    private function command(string $command, int $expected, ?string $label = null): void
    {
        $data = $command . "\r\n";
        for ($sent = 0; $sent < strlen($data); $sent += $written) {
            $written = @fwrite($this->socket, substr($data, $sent));
            if (!$written) {
                throw new RuntimeException('The mail server closed the connection');
            }
        }
        $this->expect($expected, $label);
    }

    private function expect(int $expected, ?string $label = null): void
    {
        $reply = '';
        do {
            $line = fgets($this->socket, 1024);
            if ($line === false) {
                throw new RuntimeException('The mail server did not answer');
            }
            $reply .= $line;
        } while (isset($line[3]) && $line[3] === '-'); // "250-" means more lines follow
        if ((int) substr($line, 0, 3) !== $expected) {
            throw new RuntimeException('Mail server refused' . ($label ? " the $label" : '') . ': ' . $this->oneLine($reply));
        }
    }

    private function close(): void
    {
        if ($this->socket) {
            @fwrite($this->socket, "QUIT\r\n");
            @fclose($this->socket);
            $this->socket = null;
        }
    }
}
