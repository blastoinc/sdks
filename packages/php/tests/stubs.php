<?php
declare(strict_types=1);

namespace Illuminate\Support {
    class ServiceProvider
    {
        public function __construct(public object $app) {}
        protected function mergeConfigFrom($path, $name): void
        {
            $this->app[$name] = require $path;
        }
        protected function publishes($paths, $tag): void
        {
            $this->app['publish'] = $tag;
        }
    }
}

namespace Symfony\Component\EventDispatcher {
    interface EventSubscriberInterface
    {
        public static function getSubscribedEvents(): array;
    }
}

namespace Symfony\Component\HttpKernel {
    class KernelEvents
    {
        public const EXCEPTION = 'kernel.exception';
    }
}

namespace Symfony\Component\HttpKernel\Bundle {
    class AbstractBundle {}
}

namespace Symfony\Component\DependencyInjection {
    class ContainerBuilder {}
}

namespace Symfony\Component\DependencyInjection\Loader\Configurator {
    class ContainerConfigurator
    {
        public array $ids = [];
        public array $tags = [];
        public function services(): self { return $this; }
        public function set($id): self { $this->ids[] = $id; return $this; }
        public function factory($factory): self { return $this; }
        public function autowire(): self { return $this; }
        public function tag($tag): self { $this->tags[] = $tag; return $this; }
    }
}

namespace {
    function env($name) { return $name === 'BLASTO_CORE_URL' ? 'https://example.test' : 'test-key'; }
    function config_path($file) { return $file; }
    function add_filter($name, $callback) { $GLOBALS['hooks'][$name] = $callback; }
    function add_action($name, $callback, $priority, $acceptedArgs = 1) {
        check($acceptedArgs === 0);
        add_filter($name, $callback);
    }
    function wp_doing_ajax() { return true; }
    function is_wp_error($value) { return is_object($value) && method_exists($value, 'get_error_message'); }
}
