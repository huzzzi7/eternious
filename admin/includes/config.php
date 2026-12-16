<?php
declare(strict_types=1);

// Settings, logging and error handling. Every PHP entry point loads this file first.

// Laragon shows errors in the page by default; visitors must never see them
ini_set('display_errors', '0');
error_reporting(E_ALL);

/** Public folder: dist/ locally, public_html/ on Hostinger */
define('WEB_ROOT', dirname(__DIR__, 2));
/** One level above the public folder: not reachable from the web */
define('PRIVATE_ROOT', dirname(WEB_ROOT));

/** Reads KEY=VALUE lines. Skips blank lines and # comments. */
function load_env_file(string $path): void
{
    foreach (file($path, FILE_IGNORE_NEW_LINES) ?: [] as $line) {
        $line = trim(preg_replace('/^\xEF\xBB\xBF/', '', $line)); // Notepad may add a BOM
        if ($line === '' || $line[0] === '#' || !str_contains($line, '=')) {
            continue;
        }
        [$key, $value] = array_map('trim', explode('=', $line, 2));
        if (preg_match('/^(["\'])(.*)\1$/', $value, $m)) {
            $value = $m[2];
        }
        $_ENV[$key] = $value;
        putenv("$key=$value");
    }
}

// .env.local (Laragon) wins over .env (live). Each is looked for above the public folder first.
foreach (['.env.local', '.env'] as $file) {
    foreach ([PRIVATE_ROOT, WEB_ROOT] as $dir) {
        if (is_file("$dir/$file")) {
            load_env_file("$dir/$file");
            break 2;
        }
    }
}

function env(string $key, string $default = ''): string
{
    $value = $_ENV[$key] ?? '';
    return $value === '' ? $default : $value;
}

function is_local(): bool
{
    return env('APP_ENV') === 'local';
}

/** Hostinger has PHP error logging off, so problems go to our own file above the public folder. */
function app_log(string $message): void
{
    $line = '[' . gmdate('Y-m-d H:i:s') . ' UTC] ' . str_replace(["\r", "\n"], ' ', $message) . PHP_EOL;
    if (@file_put_contents(PRIVATE_ROOT . '/backend.log', $line, FILE_APPEND | LOCK_EX) === false) {
        error_log($message);
    }
}

set_exception_handler(function (Throwable $e): void {
    app_log(get_class($e) . ': ' . $e->getMessage() . ' at ' . basename($e->getFile()) . ':' . $e->getLine());
    respond(500, 'Something went wrong on our side. Please try again in a few minutes.');
});

require_once __DIR__ . '/helpers.php';
