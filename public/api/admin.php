<?php
// لوحة إدارة التراخيص — تُفتح بمفتاح الإدارة من config.php
declare(strict_types=1);
require __DIR__ . '/lib.php';

session_start();
$key = (string)cfg('admin_key');
if ($key === '' || $key === 'CHANGE-ME-TO-A-LONG-RANDOM-SECRET') { http_response_code(503); exit('اضبط admin_key في api/config.php أولًا'); }
if (isset($_POST['login'])) {
    if (hash_equals($key, (string)($_POST['key'] ?? ''))) { $_SESSION['admin'] = true; session_regenerate_id(true); }
    header('Location: admin.php'); exit;
}
if (isset($_GET['logout'])) { session_destroy(); header('Location: admin.php'); exit; }
$ok = !empty($_SESSION['admin']);
if (empty($_SESSION['csrf'])) $_SESSION['csrf'] = rid(16);
$csrf = $_SESSION['csrf'];
$msg = '';

if ($ok && $_SERVER['REQUEST_METHOD'] === 'POST') {
    if (!hash_equals($csrf, (string)($_POST['csrf'] ?? ''))) exit('csrf');
    $db = db();
    $a = $_POST['action'] ?? '';
    try {
        if ($a === 'add') {
            $n = 0;
            foreach (preg_split('/[\s,،]+/u', (string)$_POST['orders']) as $o) {
                $o = preg_replace('/\D/', '', $o);
                if ($o !== '') { create_license($o, $_POST['date'] ?: null, (string)($_POST['note'] ?? '')); $n++; }
            }
            $msg = "أضيف $n ترخيص";
        } elseif ($a === 'renew') {
            $old = preg_replace('/\D/', '', (string)$_POST['old']);
            $new = preg_replace('/\D/', '', (string)$_POST['new']);
            $s = $db->prepare('SELECT account_id FROM licenses WHERE order_no=?'); $s->execute([$old]);
            $acc = $s->fetchColumn();
            if (!$acc) throw new RuntimeException('الطلب القديم غير مرتبط بحساب بعد');
            $s = $db->prepare('SELECT * FROM licenses WHERE order_no=?'); $s->execute([$new]);
            if ($row = $s->fetch()) {
                if ($row['account_id'] && (int)$row['account_id'] !== (int)$acc) throw new RuntimeException('الطلب الجديد مستخدم في حساب آخر');
                $db->prepare('UPDATE licenses SET account_id=? WHERE order_no=?')->execute([$acc, $new]);
            } else create_license($new, $_POST['date'] ?: null, 'تجديد للطلب ' . $old, (int)$acc);
            $msg = "رُبط الطلب $new بحساب الطلب $old — يكمل المستخدم على بياناته";
        } elseif ($a === 'extend') {
            $db->prepare("UPDATE licenses SET expires_at = date(max(expires_at, date('now')), '+" . (int)cfg('license_days') . " days') WHERE order_no=?")->execute([(string)$_POST['order']]);
            $msg = 'مُددت الصلاحية';
        } elseif ($a === 'toggle') {
            $db->prepare('UPDATE licenses SET active = 1 - active WHERE order_no=?')->execute([(string)$_POST['order']]);
            $msg = 'تم تغيير الحالة';
        } elseif ($a === 'resetpin') {
            $db->prepare('UPDATE accounts SET pin_hash=NULL WHERE id=(SELECT account_id FROM licenses WHERE order_no=?)')->execute([(string)$_POST['order']]);
            $db->prepare('DELETE FROM sessions WHERE account_id=(SELECT account_id FROM licenses WHERE order_no=?)')->execute([(string)$_POST['order']]);
            $msg = 'أُعيد تعيين الرمز السري — سيختار المستخدم رمزًا جديدًا عند الدخول';
        }
    } catch (Throwable $e) { $msg = 'خطأ: ' . $e->getMessage(); }
}
$q = trim((string)($_GET['q'] ?? ''));
$rows = [];
if ($ok) {
    $sql = "SELECT l.*, a.updated_at, json_extract(a.state,'$.settings.school') AS school,
            (SELECT COUNT(*) FROM subs s WHERE s.account_id=a.id) AS subs
            FROM licenses l LEFT JOIN accounts a ON a.id=l.account_id";
    if ($q !== '') { $st = db()->prepare("$sql WHERE l.order_no LIKE ? OR school LIKE ? ORDER BY l.purchased_at DESC LIMIT 300"); $st->execute(["%$q%", "%$q%"]); }
    else $st = db()->query("$sql ORDER BY l.purchased_at DESC LIMIT 300");
    $rows = $st->fetchAll();
}
$h = fn($s) => htmlspecialchars((string)$s, ENT_QUOTES);
?><!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>إدارة التراخيص</title>
<style>
body{font-family:system-ui,Tahoma;margin:0;background:#f5f4fb;color:#1e1b4b}main{max-width:1100px;margin:auto;padding:16px}
.card{background:#fff;border-radius:14px;padding:16px;margin-bottom:14px;box-shadow:0 1px 3px #0001}
input,textarea,button{font:inherit;padding:8px 10px;border:1px solid #ccc;border-radius:8px}button{background:#5b3df5;color:#fff;border:0;cursor:pointer}
table{width:100%;border-collapse:collapse;font-size:14px}td,th{padding:6px;border-bottom:1px solid #eee;text-align:right}.off{opacity:.5}
.msg{background:#e9fbe9;padding:10px;border-radius:8px}form.inline{display:inline}.row{display:flex;gap:8px;flex-wrap:wrap;align-items:end}
</style></head><body><main>
<h2>إدارة تراخيص أداة النشاط الطلابي</h2>
<?php if (!$ok): ?>
<form method="post" class="card"><input type="password" name="key" placeholder="مفتاح الإدارة" required> <button name="login" value="1">دخول</button></form>
<?php else: ?>
<p><a href="?logout=1">خروج</a></p>
<?php if ($msg): ?><p class="msg"><?= $h($msg) ?></p><?php endif ?>
<div class="card"><h3>إضافة تراخيص</h3>
<form method="post"><input type="hidden" name="csrf" value="<?= $csrf ?>"><input type="hidden" name="action" value="add">
<textarea name="orders" rows="3" style="width:100%" placeholder="أرقام الطلبات (رقم في كل سطر أو مفصولة بفواصل)" required></textarea>
<div class="row"><label>تاريخ الشراء<br><input type="date" name="date"></label><label>ملاحظة<br><input name="note"></label><button>إضافة</button></div></form></div>
<div class="card"><h3>تجديد اشتراك (ربط طلب جديد بحساب قديم)</h3>
<form method="post" class="row"><input type="hidden" name="csrf" value="<?= $csrf ?>"><input type="hidden" name="action" value="renew">
<input name="old" placeholder="رقم الطلب القديم" required><input name="new" placeholder="رقم طلب التجديد" required><input type="date" name="date"><button>ربط وتجديد</button></form></div>
<div class="card"><form class="row"><input name="q" value="<?= $h($q) ?>" placeholder="بحث برقم الطلب أو اسم المدرسة"><button>بحث</button></form>
<table><tr><th>الطلب</th><th>المدرسة</th><th>الشراء</th><th>الانتهاء</th><th>الحساب</th><th>آخر تحديث</th><th>مشاركات</th><th></th></tr>
<?php foreach ($rows as $r): ?><tr class="<?= $r['active'] ? '' : 'off' ?>">
<td><?= $h($r['order_no']) ?><br><small><?= $h($r['note']) ?></small></td><td><?= $h($r['school']) ?></td><td><?= $h($r['purchased_at']) ?></td><td><?= $h($r['expires_at']) ?></td>
<td><?= $r['account_id'] ? '#' . (int)$r['account_id'] : '—' ?></td><td><?= $h($r['updated_at']) ?></td><td><?= (int)$r['subs'] ?></td>
<td><?php foreach (['extend' => 'تمديد سنة', 'toggle' => $r['active'] ? 'إيقاف' : 'تفعيل', 'resetpin' => 'إعادة الرمز'] as $act => $label): ?>
<form method="post" class="inline" onsubmit="return confirm('<?= $label ?>؟')"><input type="hidden" name="csrf" value="<?= $csrf ?>"><input type="hidden" name="action" value="<?= $act ?>"><input type="hidden" name="order" value="<?= $h($r['order_no']) ?>"><button style="padding:4px 8px;font-size:12px"><?= $label ?></button></form>
<?php endforeach ?></td></tr><?php endforeach ?>
</table></div>
<?php endif ?>
</main></body></html>
