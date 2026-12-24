<?php
declare(strict_types=1);

namespace Blasto\Adapters\CodeIgniter;

use Blasto\BlastoClient;
use Blasto\Config;

class BlastoLibrary
{
    private BlastoClient $client;
    private bool $installed = false;

    public function __construct(?BlastoClient $client = null)
    {
        $this->client = $client ?? new BlastoClient(Config::fromEnv());
    }

    public function reportBug(string $title, array $context = []): bool
    {
        return $this->client->reportBug($title, $context);
    }

    public function captureException(\Throwable $error): void
    {
        $this->client->captureException($error);
    }

    public function register(): void
    {
        if ($this->installed) {
            return;
        }
        $this->installed = true;
        $previous = set_exception_handler(function (\Throwable $error) use (&$previous) {
            $this->captureException($error);
            if ($previous) {
                $previous($error);
                return;
            }
            throw $error;
        });
        $priorError = set_error_handler(function (int $level, string $message, string $file, int $line) use (&$priorError) {
            if (error_reporting() & $level) {
                $this->client->reportBug($message, ['level' => $level, 'line' => $line]);
            }
            return $priorError ? $priorError($level, $message, $file, $line) : false;
        });
    }
}
