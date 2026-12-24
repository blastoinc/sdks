<?php
declare(strict_types=1);

namespace Blasto\Adapters\Laravel;

use Blasto\BlastoClient;

final class ReportException
{
    public function __construct(private BlastoClient $client) {}

    public function __invoke(\Throwable $error): void
    {
        $this->client->captureException($error);
    }
}
