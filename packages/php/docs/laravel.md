# Laravel

1. Complete [PHP setup](../README.md). Set both environment variables before caching Laravel configuration.
2. Add `Blasto\Adapters\Laravel\BlastoServiceProvider::class` to the provider list in `bootstrap/providers.php` or your application's `config/app.php`.
3. Run `php artisan vendor:publish --tag=blasto-config`. Edit `config/blasto.php` to set `denylist`, `maxQueueSize` and `dropPolicy`. Refresh the configuration cache if enabled.

The provider binds one `Blasto\BlastoClient` and attaches an invokable callback to the exception handler's `reportable` hook. Laravel's own reporting continues. If you bind your own client without the provider, attach the callback in your handler's `register()` method.

```php
$report = new \Blasto\Adapters\Laravel\ReportException(app(\Blasto\BlastoClient::class));
$this->reportable($report(...));
```

For request method context, add `Blasto\Adapters\Laravel\Middleware::class` to a route's middleware list. It captures and rethrows the same exception. Keep deduplication enabled if you install both hooks.

In a development route, call `report(new RuntimeException('Laravel probe'))` and return a normal response. Confirm one intake event. In long-lived queue workers, call `app(\Blasto\BlastoClient::class)->flush()` after a job finishes.
