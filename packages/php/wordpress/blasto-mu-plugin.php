<?php
/**
 * Plugin Name: Blasto Intake
 * Description: Report WordPress failures to the tenant's Blasto Core Intake Gateway.
 */
defined('ABSPATH') || exit;

use Blasto\Adapters\WordPress\WordPressAdapter;
use Blasto\BlastoClient;
use Blasto\Config;

(function () {
    $autoload = defined('BLASTO_AUTOLOAD') ? BLASTO_AUTOLOAD : ABSPATH . 'vendor/autoload.php';
    if (is_readable($autoload)) {
        require_once $autoload;
    }
    if (!class_exists(BlastoClient::class)) {
        return;
    }
    $url = defined('BLASTO_CORE_URL') ? BLASTO_CORE_URL : getenv('BLASTO_CORE_URL');
    $key = defined('BLASTO_INTAKE_KEY') ? BLASTO_INTAKE_KEY : getenv('BLASTO_INTAKE_KEY');
    if ($url && $key) {
        try {
            $config = new Config($url, $key, registerShutdown: false);
            (new WordPressAdapter(new BlastoClient($config)))->register();
        } catch (InvalidArgumentException) {
            // Leave WordPress available when configuration is incomplete.
        }
    }
})();
