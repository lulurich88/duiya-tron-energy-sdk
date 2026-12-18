<?php
declare(strict_types=1);

/**
 * Zero-dependency PHP 8+ example for DuiYa API V2 (HMAC-SHA256).
 * Docs: https://duiya.org/en/api/ | OpenAPI: https://duiya.org/swagger_v2.json
 */

function duiya_sign_headers(string $apiKey, string $apiSecret, ?int $timestamp = null): array
{
    $ts = (string) ($timestamp ?? time());
    $sig = hash_hmac('sha256', $apiKey . $ts, $apiSecret);
    return [
        'x-api-key: ' . $apiKey,
        'x-timestamp: ' . $ts,
        'x-signature: ' . $sig,
    ];
}

function duiya_request(string $baseUrl, string $apiKey, string $apiSecret, string $method, string $path, ?array $body = null): array
{
    $parts = parse_url($baseUrl);
    $scheme = strtolower((string) ($parts['scheme'] ?? ''));
    $host = strtolower((string) ($parts['host'] ?? ''));
    if ($scheme !== 'https' || $host === '' || str_contains($host, 'api.invalid')) {
        throw new RuntimeException('DUIYA_API_BASE_URL must be an https:// host assigned upon onboarding (https://t.me/wanglei).');
    }

    $headers = duiya_sign_headers($apiKey, $apiSecret);
    $ch = curl_init(rtrim($baseUrl, '/') . $path);
    curl_setopt_array($ch, [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_CUSTOMREQUEST => strtoupper($method),
        CURLOPT_FOLLOWLOCATION => false,
        CURLOPT_TIMEOUT => 10,
    ]);

    if ($body !== null) {
        $headers[] = 'Content-Type: application/x-www-form-urlencoded';
        curl_setopt($ch, CURLOPT_POSTFIELDS, http_build_query($body));
    }

    curl_setopt($ch, CURLOPT_HTTPHEADER, $headers);
    $raw = curl_exec($ch);
    $err = curl_error($ch);
    $status = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);

    if ($raw === false) {
        throw new RuntimeException('cURL error: ' . $err);
    }

    $data = json_decode($raw, true, 512, JSON_THROW_ON_ERROR);
    if ($status < 200 || $status >= 300 || ($data['code'] ?? null) !== 1) {
        throw new RuntimeException($data['msg'] ?? ('HTTP ' . $status));
    }
    return $data['data'] ?? [];
}

$baseUrl = getenv('DUIYA_API_BASE_URL') ?: '';
$apiKey = getenv('DUIYA_API_KEY') ?: '';
$apiSecret = getenv('DUIYA_API_SECRET') ?: '';

if ($baseUrl === '' || str_contains($baseUrl, 'api.invalid') || $apiKey === '' || $apiSecret === '') {
    echo "Configure DUIYA_API_BASE_URL, DUIYA_API_KEY and DUIYA_API_SECRET in environment variables.\n";
    echo "Public quotes endpoint (no API key): https://duiya.org/public/market\n";
    exit(0);
}

$info = duiya_request($baseUrl, $apiKey, $apiSecret, 'GET', '/user_info');
echo json_encode($info, JSON_PRETTY_PRINT) . "\n";
