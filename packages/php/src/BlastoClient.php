<?php
declare(strict_types=1);

namespace Blasto;

final class BlastoClient
{
    private BackpressureQueue $queue;
    private Redactor $redactor;
    private bool $registered = false;

    public function __construct(private Config $config, private Transport $transport = new HttpTransport())
    {
        $this->queue = new BackpressureQueue($config);
        $this->redactor = new Redactor($config->denylist, $config->intakeKey);
        if ($config->registerShutdown) {
            $this->registerShutdownHandler();
        }
    }

    public function registerShutdownHandler(): void
    {
        if (!$this->registered) {
            register_shutdown_function($this->flush(...));
            $this->registered = true;
        }
    }

    public function reportBug(string|BugReport $report, array $context = []): bool
    {
        $bug = is_string($report) ? new BugReport($report, context: $context) : $report;
        return $this->enqueue('/api/intake/bugs', $bug);
    }

    public function submitFeatureRequest(string|FeatureRequest $request, array $context = []): bool
    {
        $feature = is_string($request) ? new FeatureRequest($request, context: $context) : $request;
        return $this->enqueue('/api/intake/feature-requests', $feature);
    }

    public function captureException(\Throwable $error, array $context = []): bool
    {
        $bug = new BugReport($error->getMessage() ?: $error::class, context: $context);
        $frames = [$error->getFile() . ':' . $error->getLine()];
        foreach (array_slice($error->getTrace(), 0, 20) as $frame) {
            $frames[] = ($frame['class'] ?? '') . ($frame['type'] ?? '') . ($frame['function'] ?? '')
                . ' ' . ($frame['file'] ?? '') . ':' . ($frame['line'] ?? '');
        }
        return $this->enqueue('/api/intake/bugs', $bug, [
            'type' => $error::class, 'stack' => implode("\n", $frames),
        ]);
    }

    private function enqueue(string $path, BugReport|FeatureRequest $report, ?array $exception = null): bool
    {
        try {
            if (trim($report->title) === '') {
                return false;
            }
            $payload = array_filter([
                'title' => $report->title,
                'description' => $report->description,
                'exception' => $exception,
                'context' => $report->context ?: null,
            ], static fn($value) => $value !== null);
            $clean = $this->redactor->redact($payload);
            foreach (['context', 'exception'] as $key) {
                if (!is_array($clean[$key] ?? null)) {
                    unset($clean[$key]);
                }
            }
            if (is_array($clean['context'] ?? null)) {
                $clean['context'] = (object) $clean['context'];
            }
            $body = json_encode($clean, JSON_THROW_ON_ERROR | JSON_INVALID_UTF8_SUBSTITUTE);
            return strlen($body) <= 60000 && $this->queue->push([$path, $body], $path . ':' . $clean['title']);
        } catch (\Throwable) {
            return false;
        }
    }

    public function flush(): int
    {
        $deadline = hrtime(true) / 1e6 + $this->config->timeoutMs;
        $sent = 0;
        $headers = ['Content-Type: application/json', 'Authorization: Bearer ' . $this->config->intakeKey];
        while (($remaining = (int) ceil($deadline - hrtime(true) / 1e6)) > 0 && ($item = $this->queue->pop())) {
            [$path, $body] = $item;
            try {
                if ($this->transport->send($this->config->coreUrl . $path, $body, $headers, $remaining)) {
                    ++$sent;
                }
            } catch (\Throwable) {
                // Keep the host's error handling independent of delivery.
            }
        }
        return $sent;
    }
}
