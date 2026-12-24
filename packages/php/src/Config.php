<?php
declare(strict_types=1);

namespace Blasto;

final class Config
{
    public readonly string $coreUrl;

    public function __construct(
        string $coreUrl,
        public readonly string $intakeKey,
        public readonly int $maxQueueSize = 100,
        public readonly string $dropPolicy = 'drop-oldest',
        public readonly int $maxPerMinute = 60,
        public readonly int $dedupWindowMs = 5000,
        public readonly int $timeoutMs = 1500,
        public readonly array $denylist = [],
        public readonly bool $registerShutdown = true,
    ) {
        $url = parse_url($coreUrl);
        if (!isset($url['host']) || !in_array($url['scheme'] ?? '', ['http', 'https'], true)
            || isset($url['user']) || isset($url['query']) || isset($url['fragment'])
            || $intakeKey === '' || preg_match('/\s/', $intakeKey)) {
            throw new \InvalidArgumentException('Invalid gateway configuration');
        }
        if ($maxQueueSize < 1 || $maxPerMinute < 1 || $dedupWindowMs < 0 || $timeoutMs < 1
            || !in_array($dropPolicy, ['drop-oldest', 'drop-newest'], true)) {
            throw new \InvalidArgumentException('Invalid queue limits, drop policy or timeout');
        }
        $this->coreUrl = rtrim($coreUrl, '/');
    }

    public static function fromEnv(): self
    {
        return new self((string) getenv('BLASTO_CORE_URL'), (string) getenv('BLASTO_INTAKE_KEY'));
    }
}
