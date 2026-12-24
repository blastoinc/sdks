# Blasto for PHP

`blasto/sdk` supports PHP 8.1 and newer. Its only Composer requirement is PHP. The HTTP transport selects cURL when available and otherwise uses PHP streams. Framework classes load only when used.

## Install and configure

1. Run `composer require blasto/sdk` in your project. For a local checkout, first run `composer config repositories.blasto path /absolute/path/to/packages/php` and use `composer require "blasto/sdk:@dev"`.
2. Supply `BLASTO_CORE_URL` and `BLASTO_INTAKE_KEY` to PHP through your deployment environment. Use the tenant's HTTPS Blasto Core Intake Gateway URL and intake-only key. No model credentials are needed. Make sure the web process receives the same environment as the CLI.
3. Create a client and enqueue a synthetic report.

```php
<?php
require __DIR__ . '/vendor/autoload.php';

use Blasto\BlastoClient;
use Blasto\Config;

$client = new BlastoClient(Config::fromEnv());
$client->reportBug('Checkout failed', ['step' => 'payment']);
```

## Walkthroughs

- [Plain PHP](docs/plain-php.md) covers exceptions, features, redaction and long-running workers.
- [Laravel](docs/laravel.md) covers the service provider, configuration, reporting hook and middleware.
- [Symfony](docs/symfony.md) covers the bundle, container and kernel exception subscriber.
- [CodeIgniter](docs/codeigniter.md) covers the CI3 library and CI4 event registration.
- [WordPress](docs/wordpress.md) covers the must-use plugin, REST, AJAX and fatal errors.

## Operational defaults

`reportBug`, `submitFeatureRequest` and `captureException` return a boolean indicating queue admission. A shutdown handler calls `flush()` unless disabled. This is deferred synchronous I/O in PHP. It can add time at shutdown. For a latency-sensitive request, finish the response before flushing where the server supports it.

The default queue holds 100 pending events, evicts the oldest and accepts up to 60 per minute per client. Identical sanitized titles on one route are suppressed for five seconds. Pending events stay in process memory. The 1500 ms timeout is shared across the drain. Streams require `allow_url_fopen` and HTTPS support. Failed deliveries are discarded.

Run `php tests/run.php` in this directory. Run `php -n tests/run.php` to exercise the stream path on a build with cURL as a shared extension.
