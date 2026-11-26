<?php
declare(strict_types=1);
require __DIR__ . '/lib.php';

$r = $_GET['r'] ?? '';
$m = $_SERVER['REQUEST_METHOD'] ?? 'GET';

try {
    switch ("$m $r") {

    /* ============ الدخول ============ */
    case 'POST login': {
        $b = body();
        $order = clean_str($b['order'] ?? '', 40);
        $order = preg_replace('/\D/u', '', strtr($order, ['٠'=>'0','١'=>'1','٢'=>'2','٣'=>'3','٤'=>'4','٥'=>'5','٦'=>'6','٧'=>'7','٨'=>'8','٩'=>'9']));
        $pin = strtr((string)($b['pin'] ?? ''), ['٠'=>'0','١'=>'1','٢'=>'2','٣'=>'3','٤'=>'4','٥'=>'5','٦'=>'6','٧'=>'7','٨'=>'8','٩'=>'9']);
        if ($order === '') fail('أدخل رقم الطلب');
        rate_limit('login', 20, 600);
        $db = db();
        $s = $db->prepare('SELECT * FROM licenses WHERE order_no=?'); $s->execute([$order]);
        $lic = $s->fetch();
        if (!$lic || !$lic['active']) fail('رقم الطلب غير موجود. تأكد من الرقم أو تواصل مع الدعم الفني', 404);

        if (!$lic['account_id']) {
            $db->prepare('INSERT INTO accounts (pub, created_at) VALUES (?, ?)')->execute([rid(9), now()]);
            $lic['account_id'] = (int)$db->lastInsertId();
            $db->prepare('UPDATE licenses SET account_id=? WHERE order_no=?')->execute([$lic['account_id'], $order]);
        }
        $acc = $db->prepare('SELECT * FROM accounts WHERE id=?'); $acc->execute([$lic['account_id']]); $acc = $acc->fetch();
        $best = license_of((int)$acc['id']);
        if (!$best || $best['expires_at'] < gmdate('Y-m-d'))
            fail('انتهت صلاحية الترخيص بتاريخ ' . ($best['expires_at'] ?? $lic['expires_at']) . '. جدّد اشتراكك وستكمل على خطتك وتقاريرك السابقة', 402, ['expired' => true]);

        if (!$acc['pin_hash']) {
            if (!preg_match('/^\d{4,8}$/', $pin)) out(['needPin' => true, 'first' => true]);
            $db->prepare('UPDATE accounts SET pin_hash=? WHERE id=?')->execute([password_hash($pin, PASSWORD_DEFAULT), $acc['id']]);
        } else {
            if ($pin === '') out(['needPin' => true, 'first' => false]);
            $fk = 'acc' . $acc['id'];
            $f = $db->prepare('SELECT n, t FROM login_fail WHERE k=?'); $f->execute([$fk]); $f = $f->fetch();
            if ($f && (int)$f['n'] >= 8 && time() - (int)$f['t'] < 900) fail('محاولات خاطئة كثيرة، حاول بعد ١٥ دقيقة', 429);
            if (!password_verify($pin, $acc['pin_hash'])) {
                $db->prepare('INSERT INTO login_fail (k, n, t) VALUES (?, 1, ?) ON CONFLICT(k) DO UPDATE SET n = CASE WHEN ? - t > 900 THEN 1 ELSE n + 1 END, t = ?')
                   ->execute([$fk, time(), time(), time()]);
                fail('الرمز السري غير صحيح', 403, ['needPin' => true]);
            }
            $db->prepare('DELETE FROM login_fail WHERE k=?')->execute([$fk]);
        }
        $tok = rid(32);
        $db->prepare('INSERT INTO sessions (token, account_id, created_at, last_seen) VALUES (?,?,?,?)')->execute([hash('sha256', $tok), $acc['id'], now(), now()]);
        out(['token' => $tok, 'expires' => $best['expires_at']]);
    }

    case 'POST logout': {
        $tok = bearer();
        if ($tok) db()->prepare('DELETE FROM sessions WHERE token=?')->execute([hash('sha256', $tok)]);
        out(['ok' => true]);
    }

    case 'POST pin': {
        $acc = auth(); $b = body();
        if (!password_verify((string)($b['old'] ?? ''), (string)$acc['pin_hash'])) fail('الرمز الحالي غير صحيح', 403);
        if (!preg_match('/^\d{4,8}$/', (string)($b['new'] ?? ''))) fail('الرمز الجديد من ٤ إلى ٨ أرقام');
        db()->prepare('UPDATE accounts SET pin_hash=? WHERE id=?')->execute([password_hash((string)$b['new'], PASSWORD_DEFAULT), $acc['id']]);
        out(['ok' => true]);
    }

    /* ============ بيانات الحساب ============ */
    case 'GET state': {
        $acc = auth();
        $orders = db()->prepare('SELECT order_no FROM licenses WHERE account_id=? ORDER BY purchased_at');
        $orders->execute([$acc['id']]);
        out([
            'state' => $acc['state'] ? json_decode($acc['state'], true) : null,
            'version' => (int)$acc['version'],
            'pub' => $acc['pub'],
            'share' => $acc['share_token'],
            'expires' => $acc['license']['expires_at'],
            'orders' => array_column($orders->fetchAll(), 'order_no'),
        ]);
    }

    case 'PUT state': {
        $acc = auth(); $b = body();
        if (!isset($b['state']) || !is_array($b['state'])) fail('بيانات غير صالحة');
        $json = json_encode($b['state'], JSON_UNESCAPED_UNICODE);
        if (strlen($json) > 8 * 1024 * 1024) fail('حجم البيانات كبير جدًا', 413);
        $ver = (int)($b['version'] ?? -1);
        $db = db();
        $u = $db->prepare('UPDATE accounts SET state=?, version=version+1, updated_at=? WHERE id=? AND version=?');
        $u->execute([$json, now(), $acc['id'], $ver]);
        if ($u->rowCount() === 0) {
            $cur = $db->prepare('SELECT state, version FROM accounts WHERE id=?'); $cur->execute([$acc['id']]); $cur = $cur->fetch();
            out(['error' => 'conflict', 'state' => json_decode((string)$cur['state'], true), 'version' => (int)$cur['version']], 409);
        }
        out(['version' => $ver + 1]);
    }

    /* ============ مشاركات الطلاب (حضور/ميول) ============ */
    case 'GET subs': {
        $acc = auth();
        $since = (int)($_GET['since'] ?? 0);
        $s = db()->prepare('SELECT id, kind, program, data, created_at FROM subs WHERE account_id=? AND id>? ORDER BY id LIMIT 5000');
        $s->execute([$acc['id'], $since]);
        $rows = array_map(fn($x) => ['id' => (int)$x['id'], 'kind' => $x['kind'], 'program' => $x['program'], 'data' => json_decode($x['data'], true), 'at' => $x['created_at']], $s->fetchAll());
        out(['subs' => $rows]);
    }

    case 'DELETE subs': {
        $acc = auth();
        db()->prepare('DELETE FROM subs WHERE id=? AND account_id=?')->execute([(int)($_GET['id'] ?? 0), $acc['id']]);
        out(['ok' => true]);
    }

    /* ============ صور الشواهد ============ */
    case 'POST photo': {
        $acc = auth();
        $f = $_FILES['file'] ?? null;
        if (!$f || $f['error'] !== UPLOAD_ERR_OK) fail('لم يتم رفع الصورة');
        if ($f['size'] > 4 * 1024 * 1024) fail('حجم الصورة كبير (الحد ٤ ميجابايت)');
        $info = @getimagesize($f['tmp_name']);
        $mime = $info['mime'] ?? '';
        if (!in_array($mime, ['image/jpeg', 'image/png', 'image/webp'], true)) fail('صيغة الصورة غير مدعومة');
        $cnt = db()->prepare('SELECT COUNT(*) FROM photos WHERE account_id=?'); $cnt->execute([$acc['id']]);
        if ((int)$cnt->fetchColumn() >= 2000) fail('تجاوزت الحد الأقصى للصور');
        $id = rid(12);
        $dir = data_dir() . '/photos/' . $acc['id'];
        if (!is_dir($dir)) mkdir($dir, 0775, true);
        if (!move_uploaded_file($f['tmp_name'], "$dir/$id")) fail('تعذر حفظ الصورة', 500);
        db()->prepare('INSERT INTO photos (id, account_id, program, mime, size, created_at) VALUES (?,?,?,?,?,?)')
            ->execute([$id, $acc['id'], clean_str($_POST['program'] ?? '', 60), $mime, (int)$f['size'], now()]);
        out(['id' => $id]);
    }

    case 'GET photo': {
        $id = preg_replace('/[^A-Za-z0-9_-]/', '', (string)($_GET['id'] ?? ''));
        if (isset($_GET['v'])) {
            $s = db()->prepare('SELECT id FROM accounts WHERE share_token=?'); $s->execute([(string)$_GET['v']]);
            $accId = $s->fetchColumn();
            if (!$accId) fail('غير مصرح', 403);
        } else {
            $accId = auth()['id'];
        }
        $p = db()->prepare('SELECT * FROM photos WHERE id=? AND account_id=?'); $p->execute([$id, $accId]);
        $p = $p->fetch();
        $path = data_dir() . "/photos/$accId/$id";
        if (!$p || !is_file($path)) fail('الصورة غير موجودة', 404);
        header('Content-Type: ' . $p['mime']);
        header('Cache-Control: private, max-age=86400');
        header('X-Content-Type-Options: nosniff');
        readfile($path);
        exit;
    }

    case 'DELETE photo': {
        $acc = auth();
        $id = preg_replace('/[^A-Za-z0-9_-]/', '', (string)($_GET['id'] ?? ''));
        db()->prepare('DELETE FROM photos WHERE id=? AND account_id=?')->execute([$id, $acc['id']]);
        @unlink(data_dir() . "/photos/{$acc['id']}/$id");
        out(['ok' => true]);
    }

    /* ============ رابط الاطلاع للمدير ============ */
    case 'POST share': {
        $acc = auth();
        $tok = rid(18);
        db()->prepare('UPDATE accounts SET share_token=? WHERE id=?')->execute([$tok, $acc['id']]);
        out(['share' => $tok]);
    }
    case 'DELETE share': {
        $acc = auth();
        db()->prepare('UPDATE accounts SET share_token=NULL WHERE id=?')->execute([$acc['id']]);
        out(['ok' => true]);
    }

    case 'GET view': {
        $tok = (string)($_GET['v'] ?? '');
        if (strlen($tok) < 10) fail('الرابط غير صحيح', 404);
        $s = db()->prepare('SELECT * FROM accounts WHERE share_token=?'); $s->execute([$tok]);
        $acc = $s->fetch();
        if (!$acc) fail('هذا الرابط أُلغي أو غير صحيح', 404);
        $lic = license_of((int)$acc['id']);
        if (!$lic || $lic['expires_at'] < gmdate('Y-m-d')) fail('هذه الصفحة غير متاحة حاليًا', 410);
        $state = state_of($acc);
        foreach (($state['teachers'] ?? []) as $i => $t) unset($state['teachers'][$i]['phone']);
        $subs = db()->prepare('SELECT id, kind, program, data, created_at FROM subs WHERE account_id=? ORDER BY id');
        $subs->execute([$acc['id']]);
        $rows = array_map(fn($x) => ['id' => (int)$x['id'], 'kind' => $x['kind'], 'program' => $x['program'], 'data' => json_decode($x['data'], true), 'at' => $x['created_at']], $subs->fetchAll());
        out(['state' => $state, 'subs' => $rows]);
    }

    /* ============ الصفحات العامة: QR الحضور والتقييم + استبانة الميول ============ */
    case 'GET public': {
        $acc = account_by_pub((string)($_GET['a'] ?? ''));
        $st = state_of($acc);
        $set = $st['settings'] ?? [];
        $info = ['school' => $set['school'] ?? '', 'gender' => $set['gender'] ?? 'b', 'stages' => $set['stages'] ?? []];
        if (isset($_GET['p'])) {
            foreach (($st['programs'] ?? []) as $p) {
                if (($p['id'] ?? '') === $_GET['p']) {
                    $info['program'] = ['title' => $p['title'], 'domain' => $p['domain'], 'date' => $p['date'], 'place' => $p['place'] ?? '', 'stages' => $p['stages'] ?? [], 'open' => ($p['qrOpen'] ?? true) !== false];
                    out($info);
                }
            }
            fail('البرنامج غير موجود', 404);
        }
        $info['surveyOpen'] = ($set['surveyOpen'] ?? true) !== false;
        out($info);
    }

    case 'POST attend': {
        $b = body();
        $acc = account_by_pub((string)($b['a'] ?? ''));
        rate_limit('attend' . $acc['id'], 40, 600);
        $st = state_of($acc);
        $prog = null;
        foreach (($st['programs'] ?? []) as $p) if (($p['id'] ?? '') === ($b['p'] ?? '')) $prog = $p;
        if (!$prog) fail('البرنامج غير موجود', 404);
        if (($prog['qrOpen'] ?? true) === false) fail('أُغلق التسجيل في هذا البرنامج', 403);
        $name = clean_str($b['name'] ?? '', 80);
        if (mb_strlen($name) < 3) fail('اكتب الاسم الثلاثي');
        $r = array_values(array_map('intval', array_slice((array)($b['r'] ?? []), 0, 3)));
        foreach ($r as $v) if ($v < 1 || $v > 3) fail('التقييم غير صالح');
        $dup = db()->prepare("SELECT COUNT(*) FROM subs WHERE account_id=? AND kind='attend' AND program=? AND json_extract(data,'$.name')=?");
        $dup->execute([$acc['id'], $prog['id'], $name]);
        if ((int)$dup->fetchColumn() > 0) out(['ok' => true, 'dup' => true]);
        db()->prepare('INSERT INTO subs (account_id, kind, program, data, ip, created_at) VALUES (?,?,?,?,?,?)')
            ->execute([$acc['id'], 'attend', $prog['id'], json_encode(['name' => $name, 'cls' => clean_str($b['cls'] ?? '', 30), 'r' => $r], JSON_UNESCAPED_UNICODE), client_ip(), now()]);
        out(['ok' => true]);
    }

    case 'POST survey': {
        $b = body();
        $acc = account_by_pub((string)($b['a'] ?? ''));
        rate_limit('survey' . $acc['id'], 40, 600);
        $st = state_of($acc);
        if (($st['settings']['surveyOpen'] ?? true) === false) fail('أُغلقت الاستبانة', 403);
        $name = clean_str($b['name'] ?? '', 80);
        if (mb_strlen($name) < 3) fail('اكتب الاسم الثلاثي');
        $allowed = ['cit', 'sci', 'cul', 'sco', 'spo', 'day'];
        $data = [
            'name' => $name,
            'cls' => clean_str($b['cls'] ?? '', 30),
            'domains' => array_values(array_intersect((array)($b['domains'] ?? []), $allowed)),
            'activities' => array_slice(array_map(fn($x) => clean_str($x, 40), (array)($b['activities'] ?? [])), 0, 20),
            'time' => clean_str($b['time'] ?? '', 40),
            'talent' => clean_str($b['talent'] ?? '', 120),
            'talentDomain' => in_array($b['talentDomain'] ?? '', $allowed, true) ? $b['talentDomain'] : '',
        ];
        db()->prepare('INSERT INTO subs (account_id, kind, program, data, ip, created_at) VALUES (?,?,?,?,?,?)')
            ->execute([$acc['id'], 'survey', null, json_encode($data, JSON_UNESCAPED_UNICODE), client_ip(), now()]);
        out(['ok' => true]);
    }

    default:
        fail('مسار غير معروف', 404);
    }
} catch (Throwable $e) {
    error_log('[nashaat] ' . $e->getMessage() . ' @ ' . $e->getFile() . ':' . $e->getLine());
    fail('حدث خطأ في الخادم، حاول مرة أخرى', 500);
}
