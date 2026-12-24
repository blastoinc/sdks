# Django

Install the [Python client](../README.md) and create `reporting.py`. Choose one hook for each exception path.

## Middleware

In `settings.py` expose the client and add the middleware after defining `MIDDLEWARE`.

```python
from reporting import client

BLASTO_CLIENT = client
MIDDLEWARE.append("blasto_sdk.adapters.django.BlastoMiddleware")
```

The `process_exception` hook captures exceptions from views, includes the request method and resolved route template, and returns `None` to preserve Django's handling.

## Signal

For uncaught request failures, register `got_request_exception` in your installed app's `AppConfig.ready` method instead.

```python
from django.apps import AppConfig

class ShopConfig(AppConfig):
    name = "shop"

    def ready(self):
        from reporting import client
        from blasto_sdk.adapters.django import connect_signal
        connect_signal(client)
```

Replace `shop` with your app name and enable this config under `INSTALLED_APPS`. The receiver reads the active exception and uses a dispatch identifier to avoid duplicate registrations. Trigger a synthetic error in a test view. Verify the usual error handling and one sanitized bug. Avoid flushing inside the view.
