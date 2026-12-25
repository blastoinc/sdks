<?php
declare(strict_types=1);

use Blasto\{BackpressureQueue, BlastoClient, BugReport, Config, FeatureRequest, HttpTransport, Redactor, Transport};
use Blasto\Adapters\CodeIgniter\BlastoLibrary;
use Blasto\Adapters\Laravel\{BlastoServiceProvider, Middleware};
use Blasto\Adapters\Symfony\{BlastoBundle, ExceptionSubscriber};
use Blasto\Adapters\WordPress\WordPressAdapter;
use Symfony\Component\DependencyInjection\ContainerBuilder;
use Symfony\Component\DependencyInjection\Loader\Configurator\ContainerConfigurator;

spl_autoload_register(static function ($name) {
    if (str_starts_with($name, 'Blasto\\')) {
        require __DIR__ . '/../src/' . str_replace('\\', '/', substr($name, 7)) . '.php';
    }
});

final class Recorder implements Transport
{
    public array $calls = [];
    public bool $fail = false;

    public function send(string $url, string $body, array $headers, int $timeoutMs): bool
    {
        $this->calls[] = compact('url', 'body', 'headers', 'timeoutMs');
        if ($this->fail) {
            $this->fail = false;
            throw new RuntimeException('Network error');
        }
        return true;
    }
}

function check(bool $ok, string $message = 'Check failed'): void
{
    if (!$ok) {
        throw new RuntimeException($message);
    }
}

function runTest(string $label, Closure $test): void
{
    $recorder = new Recorder();
    $client = new BlastoClient(new Config('https://example.test/base/', 'tenant-key', denylist: ['owner_id'], registerShutdown: false), $recorder);
    $test($client, $recorder);
    fwrite(STDOUT, "ok - $label\n");
}

runTest('no optional dependencies needed', function () {
    check(!class_exists(BlastoServiceProvider::class));
    check(!class_exists(BlastoBundle::class));
    check(!class_exists(ExceptionSubscriber::class));
    check(class_exists(HttpTransport::class));
    try {
        new Config('https://invalid.test?token=bad', 'x');
        check(false);
    } catch (InvalidArgumentException) {}
});

require __DIR__ . '/stubs.php';

runTest('recursive redaction and bounded data', function () {
    $value = [
        'customerId' => 'denied', 'email' => 'person', 'Cookie' => 'raw', 'X-API-Key' => 'unsafe',
        'list' => [['creditCard' => '123', 'password' => 'secret', 'x' => 4111111111111111]],
        'john@example.org' => "a@b.test 123-45-6789 4111 1111 1111 1111\nBearer abc\nsk-live123456\nCookie: sid=foo; test=2\nAuthorization: Basic raw\napi-key=key123\npassword=two words",
        'ok' => true,
    ];
    $value['recursive'] = &$value;
    $clean = (new Redactor(['customer_id']))->redact($value);
    check(!preg_match('/denied|person|raw|unsafe|4111|secret|@|6789|abc|live123|sid|test=2|key123|two words/', json_encode($clean)));
    check($clean['ok'] && $clean['list'][0]['password'] === '[REDACTED]');
});

runTest('both policies, storm suppression, rate reset', function () {
    foreach (['drop-oldest', 'drop-newest'] as $policy) {
        $q = new BackpressureQueue(new Config('https://tenant.test', 'key', maxQueueSize: 1, dropPolicy: $policy));
        check($q->push([1], 'a', 0));
        check($q->push([2], 'b', 10) === ($policy === 'drop-oldest'));
        check($q->pop() === ($policy === 'drop-oldest' ? [2] : [1]));
        check($q->pop() === null);
    }
    $q = new BackpressureQueue(new Config('https://tenant.test', 'key', maxPerMinute: 2));
    check($q->push([], 'a', 0));
    check(!$q->push([], 'a', 4000));
    check($q->push([], 'a', 5000));
    check(!$q->push([], 'b', 6000));
    check($q->push([], 'b', 60000));
});

runTest('queued gateway requests, exception, failure isolation', function ($client, $recorder) {
    check(!$client->reportBug(' '));
    check($client->reportBug(new BugReport('bug', 'tenant-key', ['ownerId' => 'alice'])));
    check(!$client->reportBug('bug'));
    check($client->submitFeatureRequest(new FeatureRequest('bug', 'feature')));
    check($client->captureException(new LogicException('email@example.org')));
    check(!$client->reportBug('big', ['data' => array_fill(0, 10, str_repeat('a', 7000))]));
    check(!$recorder->calls);
    $recorder->fail = true;
    check($client->flush() === 2 && $client->flush() === 0);
    foreach (['bugs', 'feature-requests', 'bugs'] as $i => $path) {
        $call = $recorder->calls[$i];
        check($call['url'] === 'https://example.test/base/api/intake/' . $path);
        check(in_array('Authorization: Bearer tenant-key', $call['headers'], true));
        check($call['timeoutMs'] > 0 && $call['timeoutMs'] <= 1500);
        check(!preg_match('/tenant-key|alice|example.org/', $call['body']));
    }
    check(json_decode($call['body'], true)['exception']['type'] === LogicException::class);
    $client->registerShutdownHandler();
    $client->registerShutdownHandler();
});

runTest('Laravel provider, reportable callback and middleware', function ($client) {
    $app = new class extends ArrayObject {
        public $callback;
        public function singleton($id, $factory): void { $this['factory'] = $factory; }
        public function make($class) { return $class === BlastoClient::class ? $this['client'] : $this; }
        public function reportable(callable $callback): void { $this->callback = $callback; }
        public function get($name) { return $this[$name]; }
    };
    $app['client'] = $client;
    $app['config'] = $app;
    $provider = new BlastoServiceProvider($app);
    $provider->register();
    $provider->boot();
    check($app['factory']($app) instanceof BlastoClient && $app['publish'] === 'blasto-config');
    ($app->callback)(new Exception('reportable'));
    $middleware = new Middleware($client);
    $req = new class { public function method() { return 'POST'; } };
    check($middleware->handle($req, fn() => 5) === 5);
    $failure = new RuntimeException('middleware');
    try {
        $middleware->handle($req, fn() => throw $failure);
        check(false);
    } catch (RuntimeException $e) {
        check($e === $failure);
    }
    check($client->flush() === 2);
});

runTest('Symfony bundle wiring and exception event', function ($client) {
    $container = new ContainerConfigurator();
    (new BlastoBundle())->loadExtension([], $container, new ContainerBuilder());
    check($container->tags === ['kernel.event_subscriber']);
    check($container->ids === [Config::class, BlastoClient::class, ExceptionSubscriber::class]);
    $event = new class {
        public function getThrowable() { return new LogicException('subscriber'); }
        public function getRequest() { return $this; }
        public function getMethod() { return 'GET'; }
    };
    $subscriber = new ExceptionSubscriber($client);
    check(isset($subscriber::getSubscribedEvents()['kernel.exception']));
    $subscriber->onException($event);
    check($client->flush() === 1);
});

runTest('CodeIgniter 3 and 4 library preserves prior handlers', function ($client) {
    $previous = [];
    set_error_handler(function ($level, $message) use (&$previous) { $previous[] = $message; return true; });
    set_exception_handler(function ($error) use (&$previous) { $previous[] = $error->getMessage(); });
    $library = new BlastoLibrary($client);
    $library->register();
    $library->register();
    trigger_error('warning', E_USER_WARNING);
    $handler = set_exception_handler(fn() => null);
    restore_exception_handler();
    $handler(new RuntimeException('exception'));
    restore_error_handler();
    restore_error_handler();
    restore_exception_handler();
    restore_exception_handler();
    check($previous === ['warning', 'exception']);
    check($library->reportBug('manual'));
    check($client->flush() === 3);
});

runTest('WordPress die, AJAX, REST, fatal shutdown and plugin entry point', function ($client, $recorder) {
    global $hooks;
    (new WordPressAdapter($client))->register();
    foreach (['wp_die_handler', 'wp_die_ajax_handler', 'wp_die_json_handler'] as $name) {
        $callback = $hooks[$name](fn($message) => $message);
        check($callback($name) === $name);
        $callback('0');
    }
    $error = new class { public function get_error_message() { return 'bad request'; } };
    check($hooks['rest_request_after_callbacks']($error) === $error);
    $response = new class { public function get_status() { return 500; } };
    check($hooks['rest_post_dispatch']($response) === $response);
    http_response_code(403);
    $hooks['wp_die_ajax_handler'](fn() => null)('');
    http_response_code(200);
    $hooks['shutdown'](['type' => E_ERROR, 'message' => 'fatal', 'line' => 4]);
    check(count($recorder->calls) === 7);
    $hooks = [];
    define('ABSPATH', __DIR__ . '/');
    define('BLASTO_CORE_URL', 'https://example.test');
    define('BLASTO_INTAKE_KEY', 'test-key');
    require __DIR__ . '/../wordpress/blasto-mu-plugin.php';
    check(isset($hooks['shutdown']));
});

require __DIR__ . '/transport_stubs.php';

runTest('HTTP transport builds bounded POST without following redirects', function () {
    global $url, $status, $options;
    $status = 202;
    $transport = new HttpTransport();
    $headers = ['Authorization: Bearer fake'];
    $endpoint = 'https://example.test/api/intake/bugs';
    $success = $transport->send($endpoint, '{}', $headers, 350);
    check($url === $endpoint);
    if (function_exists('curl_init')) {
        check($success);
        check($options[CURLOPT_TIMEOUT_MS] === 350 && !$options[CURLOPT_FOLLOWLOCATION]);
        check($options[CURLOPT_HTTPHEADER] === $headers && $options[CURLOPT_POSTFIELDS] === '{}');
    } else {
        if (function_exists('http_get_last_response_headers')) {
            check($success);
        }
        check($options['timeout'] === 0.35 && !$options['follow_location']);
        check($options['header'] === $headers && $options['content'] === '{}');
    }
    $status = 302;
    check(!$transport->send($endpoint, '{}', $headers, 350));
});
