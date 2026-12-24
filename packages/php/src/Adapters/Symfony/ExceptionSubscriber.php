<?php
declare(strict_types=1);

namespace Blasto\Adapters\Symfony;

use Blasto\BlastoClient;
use Symfony\Component\EventDispatcher\EventSubscriberInterface;
use Symfony\Component\HttpKernel\KernelEvents;

if (!interface_exists(EventSubscriberInterface::class)) {
    return;
}

final class ExceptionSubscriber implements EventSubscriberInterface
{
    public function __construct(private BlastoClient $client) {}

    public static function getSubscribedEvents(): array
    {
        return [KernelEvents::EXCEPTION => ['onException', 100]];
    }

    public function onException(object $event): void
    {
        $this->client->captureException($event->getThrowable(), [
            'method' => $event->getRequest()->getMethod(),
        ]);
    }
}
