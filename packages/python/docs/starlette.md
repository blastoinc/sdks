# Starlette

Create `reporting.py` following [the package guide](../README.md). Register pure ASGI middleware during application construction.

```python
from starlette.applications import Starlette
from starlette.middleware import Middleware
from starlette.routing import Route
from blasto_sdk.adapters.starlette import BlastoMiddleware
from reporting import client

async def probe(request):
    raise RuntimeError("Starlette probe")

app = Starlette(
    routes=[Route("/probe", probe)],
    middleware=[Middleware(BlastoMiddleware, client=client)],
)
```

The middleware forwards `scope`, `receive` and `send` without reading the request body. It observes uncaught HTTP and WebSocket exceptions, records method and route template when available, and re-raises the error. Lifespan exceptions pass through without reporting.

Run your ASGI server locally and request `/probe`. Verify a normal framework failure and one intake event. Remove the route before deployment. Keep any shutdown flush outside normal async request handling.
