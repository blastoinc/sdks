<?php
declare(strict_types=1);

namespace Blasto\Adapters\Laravel;

use Blasto\BlastoClient;
use Blasto\Config;
use Illuminate\Contracts\Debug\ExceptionHandler;
use Illuminate\Support\ServiceProvider;

if (!class_exists(ServiceProvider::class)) {
    return;
}

final class BlastoServiceProvider extends ServiceProvider
{
    private const CONFIG = __DIR__ . '/../../../config/blasto.php';

    public function register(): void
    {
        $this->mergeConfigFrom(self::CONFIG, 'blasto');
        $this->app->singleton(BlastoClient::class, static function ($app) {
            return new BlastoClient(new Config(...$app['config']->get('blasto')));
        });
    }

    public function boot(): void
    {
        $this->publishes([self::CONFIG => config_path('blasto.php')], 'blasto-config');
        $handler = $this->app->make(ExceptionHandler::class);
        if (method_exists($handler, 'reportable')) {
            $report = new ReportException($this->app->make(BlastoClient::class));
            $handler->reportable($report(...));
        }
    }
}
