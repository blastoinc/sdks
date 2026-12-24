# Blasto for Python

`blasto-sdk` uses the Python 3.10+ standard library. Framework imports are optional. Install with `python3 -m pip install blasto-sdk` or use `python3 -m pip install ./packages/python` from a checkout.

## Configure the client

1. Set `BLASTO_CORE_URL` to your tenant's HTTPS Blasto Core Intake Gateway base URL. Inject `BLASTO_INTAKE_KEY` as an environment secret. This is the only credential the SDK needs.
2. Save this module as `reporting.py` in your app and create one client per worker process.

```python
from blasto_sdk import BlastoClient, Config

client = BlastoClient(Config.from_env(denylist=("customer_id", "internal_note")))
```

3. Try `client.report_bug("Checkout failed", context={"step": "payment"})` and call `client.flush()` at the end of a short script. Check your test tenant for the synthetic report.

## Walkthroughs

| Application | Integration |
| --- | --- |
| [Plain Python](docs/plain-python.md) | Bug, feature and exception capture, limits and shutdown |
| [Django](docs/django.md) | Middleware and exception signal |
| [FastAPI](docs/fastapi.md) | ASGI middleware and exception handler |
| [Flask](docs/flask.md) | Extension, signal and error handler |
| [Starlette](docs/starlette.md) | HTTP and WebSocket middleware |
| [Celery](docs/celery.md) | Failure signal and task decorator |

## Delivery model

Capture returns a boolean indicating queue admission. A daemon thread sends sanitized snapshots via `urllib.request` with a bearer header and redirects disabled. The worker exits when idle. Network failures drop the event and leave later events eligible for delivery. `flush(timeout=1.5)` waits up to the given seconds for idle, including active sends. A true result means the worker is idle. Failed deliveries also count as completed. An `atexit` callback makes a bounded attempt on normal exit.

Each client defaults to 100 queued events, `drop-oldest` overflow, 60 admissions per minute, a five-second duplicate window and a 1.5 second socket timeout. Never flush on a hot request path. Use a shutdown or worker lifecycle hook.

From the repository root run `PYTHONPATH=packages/python python3 -m unittest discover -s packages/python/tests`. The tests require no frameworks.
