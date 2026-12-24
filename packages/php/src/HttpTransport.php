<?php
declare(strict_types=1);

namespace Blasto;

final class HttpTransport implements Transport
{
    public function send(string $url, string $body, array $headers, int $timeoutMs): bool
    {
        if (function_exists('curl_init')) {
            $handle = curl_init($url);
            curl_setopt_array($handle, [
                CURLOPT_POST => true,
                CURLOPT_POSTFIELDS => $body,
                CURLOPT_HTTPHEADER => $headers,
                CURLOPT_FOLLOWLOCATION => false,
                CURLOPT_CONNECTTIMEOUT_MS => $timeoutMs,
                CURLOPT_TIMEOUT_MS => $timeoutMs,
                CURLOPT_NOSIGNAL => true,
                CURLOPT_WRITEFUNCTION => static fn($handle, $chunk) => strlen($chunk),
            ]);
            $ok = curl_exec($handle);
            $status = curl_getinfo($handle, CURLINFO_RESPONSE_CODE);
            return $ok && $status >= 200 && $status < 300;
        }
        $context = stream_context_create(['http' => [
            'method' => 'POST',
            'header' => $headers,
            'content' => $body,
            'timeout' => $timeoutMs / 1000,
            'follow_location' => 0,
            'ignore_errors' => true,
        ]]);
        $result = @file_get_contents($url, false, $context, 0, 1024);
        $response = function_exists('http_get_last_response_headers')
            ? http_get_last_response_headers() : ($http_response_header ?? []);
        return $result !== false && preg_match('/^HTTP\/\S+ 2\d\d\b/', $response[0] ?? '') === 1;
    }
}
