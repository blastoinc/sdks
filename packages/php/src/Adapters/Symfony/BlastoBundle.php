<?php
declare(strict_types=1);

namespace Blasto\Adapters\Symfony;

use Blasto\BlastoClient;
use Blasto\Config;
use Symfony\Component\DependencyInjection\ContainerBuilder;
use Symfony\Component\DependencyInjection\Loader\Configurator\ContainerConfigurator;
use Symfony\Component\HttpKernel\Bundle\AbstractBundle;

if (!class_exists(AbstractBundle::class)) {
    return;
}

final class BlastoBundle extends AbstractBundle
{
    public function loadExtension(array $config, ContainerConfigurator $container, ContainerBuilder $builder): void
    {
        $services = $container->services();
        $services->set(Config::class)->factory([Config::class, 'fromEnv']);
        $services->set(BlastoClient::class)->autowire();
        $services->set(ExceptionSubscriber::class)->autowire()->tag('kernel.event_subscriber');
    }
}
