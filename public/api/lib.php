<?php
declare(strict_types=1);

function cfg(?string $key = null) {
    static $cfg = null;
    if ($cfg === null) {
        $file = __DIR__ . '/config.php';
        $cfg = array_merge(require __DIR__ . '/config.sample.php', is_file($file) ? require $file : []);
    }
    return $key === null ? $cfg : ($cfg[$key] ?? null);
}

function data_dir(): string {
    $d = rtrim((string)cfg('data_dir'), '/');
    if (!is_dir($d)) mkdir($d, 0775, true);
    return $d;
}

function db(): PDO {
    static $pdo = null;
    if ($pdo) return $pdo;
    $pdo = new PDO('sqlite:' . data_dir() . '/nashaat.sqlite');
    $pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
    $pdo->setAttribute(PDO::ATTR_DEFAULT_FETCH_MODE, PDO::FETCH_ASSOC);
    $pdo->exec('PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;');
    $pdo->exec("
      CREATE TABLE IF NOT EXISTS accounts (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        pin_hash TEXT, state TEXT, version INTEGER NOT NULL DEFAULT 0,
        pub TEXT UNIQUE NOT NULL, share_token TEXT UNIQUE,
        created_at TEXT NOT NULL, updated_at TEXT
      );
      CREATE TABLE IF NOT EXISTS licenses (
        order_no TEXT PRIMARY KEY, account_id INTEGER REFERENCES accounts(id),
        purchased_at TEXT NOT NULL, expires_at TEXT NOT NULL, note TEXT, active INTEGER NOT NULL DEFAULT 1
      );
      CREATE TABLE IF NOT EXISTS sessions (
        token TEXT PRIMARY KEY, account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
        created_at TEXT NOT NULL, last_seen TEXT
      );
      CREATE TABLE IF NOT EXISTS subs (
        id INTEGER PRIMARY KEY AUTOINCREMENT, account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
        kind TEXT NOT NULL, program TEXT, data TEXT NOT NULL, ip TEXT, created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS subs_acc ON subs(account_id, id);
      CREATE TABLE IF NOT EXISTS photos (
        id TEXT PRIMARY KEY, account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
        program TEXT, mime TEXT NOT NULL, size INTEGER, created_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS rate (k TEXT PRIMARY KEY, n INTEGER NOT NULL, t INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS login_fail (k TEXT PRIMARY KEY, n INTEGER NOT NULL, t INTEGER NOT NULL);
    ");
    return $pdo;
}

function now(): string { return gmdate('Y-m-d H:i:s'); }
function rid(int $bytes = 16): string { return rtrim(strtr(base64_encode(random_bytes($bytes)), '+/', '-_'), '='); }

function out($data, int $code = 200): void {
    http_response_code($code);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    echo json_encode($data, JSON_UNESCAPED_UNICODE);
    exit;
}
function fail(string $msg, int $code = 400, array $extra = []): void { out(['error' => $msg] + $extra, $code); }

function body(): array {
    static $b = null;
    if ($b !== null) return $b;
    $raw = file_get_contents('php://input') ?: '';
    $b = $raw ? (json_decode($raw, true) ?: []) : [];
    return $b;
}

function client_ip(): string { return $_SERVER['REMOTE_ADDR'] ?? '0'; }

/** حدّ بسيط لعدد الطلبات: $max خلال $window ثانية */
function rate_limit(string $key, int $max, int $window): void {
    $db = db(); $t = time(); $k = $key . '|' . client_ip();
    $row = $db->prepare('SELECT n, t FROM rate WHERE k=?'); $row->execute([$k]); $r = $row->fetch();
    if (!$r || $t - (int)$r['t'] > $window) {
        $db->prepare('REPLACE INTO rate (k, n, t) VALUES (?, 1, ?)')->execute([$k, $t]);
        return;
    }
    if ((int)$r['n'] >= $max) fail('محاولات كثيرة، حاول بعد قليل', 429);
    $db->prepare('UPDATE rate SET n = n + 1 WHERE k=?')->execute([$k]);
}

function bearer(): ?string {
    $h = $_SERVER['HTTP_AUTHORIZATION'] ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION'] ?? '';
    if (!$h && function_exists('getallheaders')) {
        foreach (getallheaders() as $k => $v) if (strtolower($k) === 'authorization') $h = $v;
    }
    if (preg_match('/Bearer\s+(\S+)/', $h, $m)) return $m[1];
    return $_GET['k'] ?? null;
}

/** صلاحية الحساب = أحدث ترخيص فعّال */
function license_of(int $accountId): ?array {
    $s = db()->prepare('SELECT * FROM licenses WHERE account_id=? AND active=1 ORDER BY expires_at DESC LIMIT 1');
    $s->execute([$accountId]);
    return $s->fetch() ?: null;
}

function auth(): array {
    $tok = bearer();
    if (!$tok) fail('يلزم تسجيل الدخول', 401);
    $s = db()->prepare('SELECT a.* FROM sessions s JOIN accounts a ON a.id = s.account_id WHERE s.token=?');
    $s->execute([hash('sha256', $tok)]);
    $acc = $s->fetch();
    if (!$acc) fail('انتهت الجلسة، سجّل الدخول من جديد', 401);
    $lic = license_of((int)$acc['id']);
    if (!$lic || $lic['expires_at'] < gmdate('Y-m-d')) fail('انتهت صلاحية الترخيص، جدّد اشتراكك لتكمل على بياناتك', 402, ['expired' => true]);
    db()->prepare('UPDATE sessions SET last_seen=? WHERE token=?')->execute([now(), hash('sha256', $tok)]);
    $acc['license'] = $lic;
    return $acc;
}

function account_by_pub(string $pub): array {
    $s = db()->prepare('SELECT * FROM accounts WHERE pub=?'); $s->execute([$pub]);
    $a = $s->fetch();
    if (!$a) fail('الرابط غير صحيح', 404);
    $lic = license_of((int)$a['id']);
    if (!$lic || $lic['expires_at'] < gmdate('Y-m-d')) fail('هذه الصفحة غير متاحة حاليًا', 410);
    return $a;
}

function state_of(array $acc): array { return $acc['state'] ? (json_decode($acc['state'], true) ?: []) : []; }

function clean_str($v, int $max = 200): string {
    $v = is_string($v) ? $v : '';
    $v = preg_replace('/[\x00-\x1F\x7F]/u', ' ', $v) ?? '';
    return mb_substr(trim($v), 0, $max);
}

/** إنشاء ترخيص (من لوحة الإدارة أو webhook سلة) */
function create_license(string $orderNo, ?string $purchasedAt = null, string $note = '', ?int $linkAccount = null): array {
    $orderNo = trim($orderNo);
    if ($orderNo === '') throw new RuntimeException('رقم الطلب فارغ');
    $purchased = $purchasedAt ?: gmdate('Y-m-d');
    $expires = gmdate('Y-m-d', strtotime($purchased . ' +' . (int)cfg('license_days') . ' days'));
    $db = db();
    $ex = $db->prepare('SELECT * FROM licenses WHERE order_no=?'); $ex->execute([$orderNo]);
    if ($row = $ex->fetch()) return $row;
    $db->prepare('INSERT INTO licenses (order_no, account_id, purchased_at, expires_at, note, active) VALUES (?,?,?,?,?,1)')
       ->execute([$orderNo, $linkAccount, $purchased, $expires, $note]);
    return ['order_no' => $orderNo, 'account_id' => $linkAccount, 'purchased_at' => $purchased, 'expires_at' => $expires, 'note' => $note, 'active' => 1];
}
