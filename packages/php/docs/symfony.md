# Symfony

Use an application with Symfony's `AbstractBundle` support. Complete [PHP setup](../README.md) and supply both variables in the **process environment** so `getenv` can read them. In `config/bundles.php` add this entry to the returned array.

```php
Blasto\Adapters\Symfony\BlastoBundle::class => ['all' => true],
```

The bundle registers `Blasto\Config`, autowires `Blasto\BlastoClient` and tags `Blasto\Adapters\Symfony\ExceptionSubscriber` as a kernel event subscriber. The subscriber listens to `KernelEvents::EXCEPTION` and records the throwable and HTTP method. Symfony still decides the response.

To use Symfony environment placeholders and a custom denylist instead, register these services directly in `config/services.yaml` and omit the bundle.

```yaml
services:
  Blasto\Config:
    arguments:
      $coreUrl: '%env(BLASTO_CORE_URL)%'
      $intakeKey: '%env(BLASTO_INTAKE_KEY)%'
      $denylist: ['account_code']
  Blasto\BlastoClient:
    autowire: true
  Blasto\Adapters\Symfony\ExceptionSubscriber:
    autowire: true
    tags: ['kernel.event_subscriber']
```

Run `php bin/console debug:event-dispatcher kernel.exception` and check for the subscriber. Trigger a synthetic controller exception locally and confirm the usual error response and one bug. For console consumers, inject the client and flush between messages.
