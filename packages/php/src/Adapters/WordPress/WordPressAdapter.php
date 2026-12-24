<?php
declare(strict_types=1);

namespace Blasto\Adapters\WordPress;

use Blasto\BlastoClient;

final class WordPressAdapter
{
    public function __construct(private BlastoClient $client) {}

    public function register(): void
    {
        foreach (['wp_die_handler', 'wp_die_ajax_handler', 'wp_die_json_handler'] as $hook) {
            add_filter($hook, $this->wrapDie(...));
        }
        add_filter('rest_request_after_callbacks', $this->restError(...));
        add_filter('rest_post_dispatch', $this->restError(...));
        add_action('shutdown', $this->shutdown(...), PHP_INT_MAX, 0);
    }

    public function wrapDie(callable $handler): \Closure
    {
        return function ($message, $title = '', $args = []) use ($handler) {
            if (is_object($message) && method_exists($message, 'get_error_message')) {
                $this->client->reportBug((string) $message->get_error_message());
            } elseif (is_string($message) && $message !== '' && $message !== '0') {
                $this->client->reportBug(strip_tags($message));
            } elseif (function_exists('wp_doing_ajax') && wp_doing_ajax() && http_response_code() >= 400) {
                $this->client->reportBug('WordPress AJAX error', ['status' => http_response_code()]);
            }
            return $handler($message, $title, $args);
        };
    }

    public function restError($result): mixed
    {
        if (is_wp_error($result)) {
            $this->client->reportBug((string) $result->get_error_message());
        } elseif (is_object($result) && method_exists($result, 'get_status') && $result->get_status() >= 400) {
            $this->client->reportBug('WordPress REST error', ['status' => $result->get_status()]);
        }
        return $result;
    }

    public function shutdown(?array $error = null): void
    {
        $error ??= error_get_last();
        if ($error && in_array($error['type'], [E_ERROR, E_PARSE, E_CORE_ERROR, E_COMPILE_ERROR, E_USER_ERROR, E_RECOVERABLE_ERROR], true)) {
            $this->client->reportBug($error['message'], ['line' => $error['line']]);
        }
        $this->client->flush();
    }
}
