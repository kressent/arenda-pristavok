<?php
/**
 * Обработчик заявок с сайта.
 * 1) проверяет поля и согласие;
 * 2) СНАЧАЛА пишет заявку в журнал на хостинге (leads/leads.csv) — это и есть хранилище заявок;
 * 3) потом шлёт уведомление в Telegram (и, если задано, копию на почту).
 * Отвечает JSON: {"ok":true} или {"ok":false,"error":"..."}. Без JavaScript — перенаправляет на thanks.html.
 * Настройки — в config.php.
 */

$config = require __DIR__ . '/config.php';

const MIN_SECONDS_ON_PAGE = 3; // боты отправляют форму мгновенно

date_default_timezone_set('Europe/Moscow');

$wantsJson = stripos($_SERVER['HTTP_ACCEPT'] ?? '', 'application/json') !== false;

function respond(bool $ok, string $error = '', int $code = 200, bool $filtered = false): void
{
    global $wantsJson;
    if (!$wantsJson) { // обычная отправка формы без JS
        if ($ok) {
            header('Location: thanks.html', true, 303);
        } else {
            http_response_code($code);
            header('Content-Type: text/html; charset=utf-8');
            echo '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width">'
               . '<p style="font:18px sans-serif;padding:24px">' . htmlspecialchars($error) . ' <a href="javascript:history.back()">Вернуться</a></p>';
        }
        exit;
    }
    http_response_code($code);
    header('Content-Type: application/json; charset=utf-8');
    header('X-Content-Type-Options: nosniff');
    $body = $ok ? ['ok' => true] : ['ok' => false, 'error' => $error];
    if ($filtered) {
        $body['filtered'] = true; // спам: заявка не сохранена, цель в Метрике не засчитывается
    }
    echo json_encode($body, JSON_UNESCAPED_UNICODE);
    exit;
}

function field(string $name, int $maxLen = 500): string
{
    $value = isset($_POST[$name]) && is_string($_POST[$name]) ? $_POST[$name] : '';
    $value = trim(preg_replace('/\s+/u', ' ', $value) ?? '');
    return mb_substr($value, 0, $maxLen, 'UTF-8');
}

function validDate(string $d): bool
{
    return $d === '' || (bool) preg_match('/^\d{4}-\d{2}-\d{2}$/', $d);
}

function ruDate(string $d): string
{
    return $d === '' ? '' : implode('.', array_reverse(explode('-', $d)));
}

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    respond(false, 'Неверный запрос.', 405);
}

// Ловушки для спам-ботов
if (field('website') !== '') {
    respond(true, '', 200, true);
}
if (isset($_POST['elapsed']) && (int) field('elapsed', 10) < MIN_SECONDS_ON_PAGE) {
    respond(true, '', 200, true);
}

$name     = field('name', 100);
$phone    = preg_replace('/[^\d+()\- ]/', '', field('phone', 30));
$console  = field('console', 60);
$dateFrom = field('date_from', 10);
$dateTo   = field('date_to', 10);
$formName = field('form_name', 60);
$source   = field('source', 100);
$page     = field('page', 300);
$agree    = field('agree', 5);

$phoneDigits = preg_replace('/\D/', '', $phone);
if (mb_strlen($name, 'UTF-8') < 2) {
    respond(false, 'Пожалуйста, укажите имя.', 422);
}
if (strlen($phoneDigits) < 10 || strlen($phoneDigits) > 15) {
    respond(false, 'Пожалуйста, укажите телефон полностью.', 422);
}
if ($agree !== '1') {
    respond(false, 'Нужно согласие на обработку персональных данных.', 422);
}
if (!validDate($dateFrom) || !validDate($dateTo) || ($dateFrom !== '' && $dateTo !== '' && $dateTo < $dateFrom)) {
    respond(false, 'Проверьте даты аренды.', 422);
}
if (preg_match('~https?://~i', $name)) {
    respond(true, '', 200, true);
}

$now = date('d.m.Y H:i:s');
$ip  = $_SERVER['REMOTE_ADDR'] ?? '';

// ---------- 1. Журнал заявок на хостинге ----------
$saved = false;
$dir = rtrim($config['leads_dir'] ?? (__DIR__ . '/leads'), '/\\');
if (!is_dir($dir)) {
    @mkdir($dir, 0750, true);
}
$file = $dir . '/leads.csv';
$isNew = !file_exists($file);
$fh = @fopen($file, 'ab');
if ($fh) {
    if (flock($fh, LOCK_EX)) {
        if ($isNew) {
            fwrite($fh, "\xEF\xBB\xBF"); // чтобы Excel открыл кириллицу
            fputcsv($fh, ['Время', 'Форма', 'Кнопка', 'Имя', 'Телефон', 'Приставка', 'С', 'По', 'Согласие', 'Версия согласия', 'Страница', 'IP'], ';');
        }
        // защита от формул в Excel: значение, начинающееся с = + - @, экранируем апострофом
        $safe = static function (string $v): string { return preg_match('/^[=+\-@]/', $v) ? "'" . $v : $v; };
        $row = [$now, $safe($formName), $safe($source), $safe($name), $phone, $safe($console), ruDate($dateFrom), ruDate($dateTo), 'да', $config['consent_version'] ?? '', $safe($page), $ip];
        $saved = fputcsv($fh, $row, ';') !== false;
        flock($fh, LOCK_UN);
    }
    fclose($fh);
}

// ---------- 2. Уведомление в Telegram ----------
$lines = [($config['site_name'] ?? 'Сайт') . ': новая заявка', 'Форма: ' . ($formName !== '' ? $formName : '—')];
if ($source !== '') $lines[] = 'Кнопка: ' . $source;
$lines[] = 'Имя: ' . $name;
$lines[] = 'Телефон: ' . $phone;
if ($console !== '') $lines[] = 'Приставка: ' . $console;
if ($dateFrom !== '' || $dateTo !== '') $lines[] = 'Даты: ' . ($dateFrom !== '' ? ruDate($dateFrom) : '?') . ' — ' . ($dateTo !== '' ? ruDate($dateTo) : '?');
$lines[] = 'Время: ' . $now;
if (!$saved) $lines[] = 'ВНИМАНИЕ: заявка не записалась в файл на хостинге — проверьте права на папку leads.';
$text = implode("\n", $lines);

$notified = false;
$token = trim($config['tg_bot_token'] ?? '');
$chats = array_filter(array_map('trim', explode(',', (string) ($config['tg_chat_id'] ?? ''))));
if ($token !== '' && $chats) {
    foreach ($chats as $chat) {
        $payload = http_build_query(['chat_id' => $chat, 'text' => $text, 'disable_web_page_preview' => 'true']);
        $url = 'https://api.telegram.org/bot' . $token . '/sendMessage';
        $result = false;
        if (function_exists('curl_init')) {
            $ch = curl_init($url);
            curl_setopt_array($ch, [CURLOPT_POST => true, CURLOPT_POSTFIELDS => $payload, CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 8]);
            $result = curl_exec($ch);
            curl_close($ch);
        } else {
            $ctx = stream_context_create(['http' => ['method' => 'POST', 'header' => 'Content-Type: application/x-www-form-urlencoded', 'content' => $payload, 'timeout' => 8]]);
            $result = @file_get_contents($url, false, $ctx);
        }
        $json = is_string($result) ? json_decode($result, true) : null;
        if (!empty($json['ok'])) $notified = true;
        else error_log('send.php: Telegram не принял сообщение для chat_id ' . $chat . ': ' . (is_string($result) ? $result : 'нет ответа'));
    }
}

// ---------- 3. Копия на почту (если задана) ----------
$mailTo = trim($config['mail_to'] ?? '');
if ($mailTo !== '') {
    $host = preg_replace('/^www\./i', '', preg_replace('/[^a-z0-9.\-]/i', '', $_SERVER['SERVER_NAME'] ?? 'localhost'));
    mb_internal_encoding('UTF-8');
    $headers = implode("\r\n", [
        'MIME-Version: 1.0',
        'Content-Type: text/plain; charset=UTF-8',
        'Content-Transfer-Encoding: 8bit',
        'From: ' . mb_encode_mimeheader('Сайт ' . $host, 'UTF-8', 'B') . ' <noreply@' . $host . '>',
    ]);
    if (@mail($mailTo, mb_encode_mimeheader('Заявка с сайта: ' . $formName, 'UTF-8', 'B'), str_replace("\n", "\r\n", $text), $headers)) {
        $notified = true;
    }
}

if (!$saved && !$notified) {
    respond(false, 'Не удалось отправить заявку. Позвоните или напишите нам в мессенджер.', 500);
}
respond(true);
