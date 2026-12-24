<?php
declare(strict_types=1);

namespace Blasto;

interface Transport
{
    public function send(string $url, string $body, array $headers, int $timeoutMs): bool;
}
