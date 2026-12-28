<?php
// The flags visitors have planted on the Moon, shared between everyone who lands there.
// A flag is a spot and one of seven paint colours. It carries no words, so there is nothing to
// moderate. GET lists the newest flags; POST {"x":12.3,"z":-4.5,"coat":"red"} plants one.
// The page works without this file: visitors then only see their own flag (see flags.ts).
declare(strict_types=1);

const COATS = ['bone', 'red', 'chinook', 'violet', 'lime', 'black', 'gold'];
const KEPT = 240;          // newest flags kept
const REACH = 170.0;       // metres from the landing site a rover can get to
const EACH_PER_DAY = 10;   // flags one address may plant in a day
const ALL_PER_DAY = 600;

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');

function answer(int $status, array $body): never {
    http_response_code($status);
    echo json_encode($body);
    exit;
}

$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
if ($method !== 'GET' && $method !== 'POST') { header('Allow: GET, POST'); answer(405, ['error' => 'method']); }

$flag = null;
if ($method === 'POST') {
    // Only this site's own pages may plant, and only with a small, well-formed request.
    $origin = parse_url($_SERVER['HTTP_ORIGIN'] ?? '');
    $from = is_array($origin) && isset($origin['host']) ? strtolower($origin['host'] . (isset($origin['port']) ? ':' . $origin['port'] : '')) : '';
    if ($from === '' || $from !== strtolower($_SERVER['HTTP_HOST'] ?? '')) answer(403, ['error' => 'origin']);
    if (!str_starts_with(strtolower($_SERVER['CONTENT_TYPE'] ?? ''), 'application/json')) answer(415, ['error' => 'type']);
    $raw = file_get_contents('php://input', false, null, 0, 201);
    if ($raw === false || strlen($raw) > 200) answer(413, ['error' => 'size']);
    $sent = json_decode($raw, true);
    $x = is_array($sent) ? ($sent['x'] ?? null) : null;
    $z = is_array($sent) ? ($sent['z'] ?? null) : null;
    $coat = is_array($sent) ? ($sent['coat'] ?? null) : null;
    if (!(is_int($x) || is_float($x)) || !(is_int($z) || is_float($z)) || !in_array($coat, COATS, true)) answer(422, ['error' => 'flag']);
    if (hypot((float) $x, (float) $z) > REACH) answer(422, ['error' => 'too far']);
    $flag = [round((float) $x, 1), round((float) $z, 1), $coat];
}

// Kept beside the web root, not inside it: out of reach of browsers, and a new deploy doesn't wipe it.
$folder = dirname(rtrim($_SERVER['DOCUMENT_ROOT'] ?? __DIR__, '/')) . '/driveway-data';
if (!is_dir($folder) && !@mkdir($folder, 0700, true) && !is_dir($folder)) answer(503, ['error' => 'storage']);
$file = @fopen($folder . '/flags.json', 'c+');
if ($file === false || !flock($file, $method === 'POST' ? LOCK_EX : LOCK_SH)) answer(503, ['error' => 'storage']);
$text = stream_get_contents($file);
$store = json_decode($text === false || $text === '' ? '{}' : $text, true);
// An unreadable file is left alone rather than overwritten.
if (!is_array($store)) answer(503, ['error' => 'storage']);
$flags = $store['flags'] ?? [];
$total = (int) ($store['total'] ?? 0);

if ($flag !== null) {
    // Addresses are never stored: only a salted hash for the daily limit,
    // replaced along with its salt by the first flag of the next day.
    $today = $store['today'] ?? [];
    $date = gmdate('Y-m-d');
    if (($today['date'] ?? '') !== $date) $today = ['date' => $date, 'salt' => bin2hex(random_bytes(16)), 'all' => 0, 'each' => []];
    $who = substr(hash('sha256', $today['salt'] . ($_SERVER['REMOTE_ADDR'] ?? '') . '|' . ($_SERVER['HTTP_X_FORWARDED_FOR'] ?? '')), 0, 16);
    if ($today['all'] >= ALL_PER_DAY || ($today['each'][$who] ?? 0) >= EACH_PER_DAY) answer(429, ['error' => 'enough for today']);
    $today['all'] += 1;
    $today['each'][$who] = ($today['each'][$who] ?? 0) + 1;
    $flags[] = $flag;
    $flags = array_slice($flags, -KEPT);
    $total += 1;
    $next = json_encode(['total' => $total, 'flags' => $flags, 'today' => $today]);
    rewind($file);
    if ($next === false || fwrite($file, $next) !== strlen($next)) answer(503, ['error' => 'storage']);
    ftruncate($file, strlen($next));
    fflush($file);
}
flock($file, LOCK_UN);
answer(200, ['total' => $total, 'flags' => $flags]);
