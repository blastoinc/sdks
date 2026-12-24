# WordPress

1. Install [blasto/sdk](../README.md) with Composer in the WordPress root. If your autoloader lives elsewhere, define `BLASTO_AUTOLOAD` in `wp-config.php` as its absolute path.
2. Supply `BLASTO_CORE_URL` and `BLASTO_INTAKE_KEY` in the web process environment. The plugin also reads constants with these names. Use secret-backed configuration and exclude credentials from source control.
3. Copy [blasto-mu-plugin.php](../wordpress/blasto-mu-plugin.php) directly into `wp-content/mu-plugins/`. Create the directory if needed. Check the Must-Use plugins list in wp-admin.

The plugin registers `WordPressAdapter` automatically. It wraps `wp_die_handler`, the AJAX and JSON die handlers, observes REST errors and inspects the last fatal error at shutdown. Existing handlers and REST responses are preserved. The shutdown hook drains the queue. Missing configuration or an unavailable autoloader leaves the plugin inactive.

For a custom denylist, use this registration in your own must-use plugin after loading Composer, in place of the supplied file.

```php
$config = new \Blasto\Config(
    getenv('BLASTO_CORE_URL'), getenv('BLASTO_INTAKE_KEY'),
    denylist: ['customer_reference'], registerShutdown: false
);
(new \Blasto\Adapters\WordPress\WordPressAdapter(new \Blasto\BlastoClient($config)))->register();
```

On a test site, return a `WP_Error` from a test REST callback. Check that the response still reaches the caller and the gateway receives a report. Avoid testing fatal errors on a live site.
