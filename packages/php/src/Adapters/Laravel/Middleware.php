<?php
declare(strict_types=1);

namespace Blasto\Adapters\Laravel;

use Blasto\BlastoClient;

final class Middleware
{
    public function __construct(private BlastoClient $client) {}

    public function handle($request, \Closure $next): mixed
    {
        try {
            return $next($request);
        } catch (\Throwable $error) {
            $this->client->captureException($error, ['method' => $request->method()]);
            throw $error;
        }
    }
}
