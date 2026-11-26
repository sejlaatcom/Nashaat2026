<?php
// Webhook سلة: ينشئ ترخيصًا تلقائيًا برقم الطلب (reference_id) عند إنشاء طلب جديد.
// في لوحة شركاء سلة: أضف Webhook لحدث order.created برابط: https://موقعك/api/salla.php
// واختر استراتيجية الأمان Signature، وضع السرّ نفسه في config.php (salla_webhook_secret).
declare(strict_types=1);
require __DIR__ . '/lib.php';

$secret = (string)cfg('salla_webhook_secret');
if ($secret === '') fail('webhook disabled', 404);

$raw = file_get_contents('php://input') ?: '';
$sig = $_SERVER['HTTP_X_SALLA_SIGNATURE'] ?? '';
if (!hash_equals(hash_hmac('sha256', $raw, $secret), $sig)) fail('invalid signature', 401);

$p = json_decode($raw, true) ?: [];
$event = $p['event'] ?? '';
$order = $p['data'] ?? [];
if (!in_array($event, ['order.created', 'order.payment.updated', 'order.status.updated'], true)) out(['ignored' => $event]);

$ref = (string)($order['reference_id'] ?? '');
if ($ref === '') out(['ignored' => 'no reference']);

$want = array_map('strval', (array)cfg('salla_product_ids'));
if ($want) {
    $ids = array_map(fn($i) => (string)($i['product_id'] ?? $i['product']['id'] ?? ''), (array)($order['items'] ?? []));
    if (!array_intersect($want, $ids)) out(['ignored' => 'product']);
}

$date = substr((string)($order['date']['date'] ?? $p['created_at'] ?? ''), 0, 10) ?: gmdate('Y-m-d');
$lic = create_license($ref, preg_match('/^\d{4}-\d{2}-\d{2}$/', $date) ? $date : null, 'سلة #' . ($order['id'] ?? ''));
out(['ok' => true, 'order' => $lic['order_no']]);
