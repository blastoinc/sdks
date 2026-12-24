# Plain PHP

Follow [installation and environment setup](../README.md). Use a single client for a request or worker. Named arguments let you tune each limit independently.

```php
<?php
require __DIR__ . '/vendor/autoload.php';

use Blasto\{BlastoClient, Config, BugReport, FeatureRequest};

$config = new Config(
    coreUrl: getenv('BLASTO_CORE_URL'),
    intakeKey: getenv('BLASTO_INTAKE_KEY'),
    denylist: ['customer_id', 'internal_note'],
    maxQueueSize: 50,
    dropPolicy: 'drop-newest',
    maxPerMinute: 30,
    dedupWindowMs: 5000,
    timeoutMs: 1000,
    registerShutdown: false,
);
$client = new BlastoClient($config);
$client->reportBug(new BugReport('Cart failed', 'After reload', ['customer_id' => 'test']));
$client->submitFeatureRequest(new FeatureRequest('Save carts', 'Resume a previous session'));
try {
    throw new RuntimeException('Synthetic checkout error');
} catch (Throwable $error) {
    $client->captureException($error, ['step' => 'checkout']);
}
echo $client->flush();
```

Run this script against a test tenant. A result of 3 means all three sends returned success. A partial result can indicate a timeout or rejected request. Avoid printing the transport headers. In production, continue your application's normal exception handling after capture.

Use `registerShutdownHandler()` once for automatic delivery, or leave `registerShutdown` at its default of true. For a long-running worker, flush between jobs. The queue holds sanitized snapshots only. Redaction covers emails, auth headers, bearer tokens, API keys, cookies, passwords, SSNs, credit cards and normalized denylist names. Inspect synthetic data with `(new Blasto\Redactor($config->denylist))->redact($data)`. Omit raw requests, uploaded files and user-entered content.
