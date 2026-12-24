<?php
declare(strict_types=1);

namespace Blasto;

final class BackpressureQueue
{
    private \SplQueue $items;
    private array $seen = [];
    private float $start = -INF;
    private int $count = 0;

    public function __construct(private Config $config)
    {
        $this->items = new \SplQueue();
    }

    public function push(array $item, string $fingerprint, ?float $nowMs = null): bool
    {
        $now = $nowMs ?? hrtime(true) / 1e6;
        if ($now - $this->start >= 60000) {
            $this->start = $now;
            $this->count = 0;
        }
        if ($this->count >= $this->config->maxPerMinute
            || $now - ($this->seen[$fingerprint] ?? -INF) < $this->config->dedupWindowMs) {
            return false;
        }
        if ($this->items->count() >= $this->config->maxQueueSize) {
            if ($this->config->dropPolicy === 'drop-newest') {
                return false;
            }
            $this->items->dequeue();
        }
        ++$this->count;
        unset($this->seen[$fingerprint]);
        $this->seen[$fingerprint] = $now;
        if (count($this->seen) > 2 * $this->config->maxPerMinute) {
            unset($this->seen[array_key_first($this->seen)]);
        }
        $this->items->enqueue($item);
        return true;
    }

    public function pop(): ?array
    {
        return $this->items->isEmpty() ? null : $this->items->dequeue();
    }
}
