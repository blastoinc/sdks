# CodeIgniter 3 and 4

Install the [PHP package](../README.md) and ensure Composer's autoloader runs before the hook. Both versions use `Blasto\Adapters\CodeIgniter\BlastoLibrary`. Its `register()` chains the existing PHP exception and error handlers and respects suppressed error levels. Register once after the framework installs its handlers.

## CodeIgniter 3

Enable `$config['enable_hooks'] = TRUE;` in `application/config/config.php`. Point `composer_autoload` at your Composer autoloader. Add `application/libraries/Blasto.php`.

```php
<?php
class Blasto extends \Blasto\Adapters\CodeIgniter\BlastoLibrary {}
```

In `application/config/hooks.php` register the library before the controller action.

```php
$hook['post_controller_constructor'][] = static function () {
    $app =& get_instance();
    $app->load->library('blasto');
    $app->blasto->register();
};
```

Inside a controller call `$this->blasto->reportBug('CI3 probe');` to check delivery.

## CodeIgniter 4

In `app/Config/Events.php` attach an early listener.

```php
\CodeIgniter\Events\Events::on('pre_system', static function () {
    $library = new \Blasto\Adapters\CodeIgniter\BlastoLibrary();
    $library->register();
});
```

Trigger a synthetic warning in a local test route. Verify that the framework still handles the warning and that intake receives the sanitized message. For errors already caught by application code, call `$library->captureException($error)` explicitly. Pass a configured client to the library constructor when you need a denylist or manual flushing.
