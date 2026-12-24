# FastAPI

Create the [shared client](../README.md). For uncaught failures, add the ASGI middleware while constructing the app.

```python
from fastapi import FastAPI
from blasto_sdk.adapters.fastapi import BlastoMiddleware
from reporting import client

app = FastAPI()
app.add_middleware(BlastoMiddleware, client=client)

@app.get("/probe")
async def probe():
    raise RuntimeError("FastAPI probe")
```

The middleware captures and re-raises failures. For a handled application exception, register an exception handler with your own response function.

```python
from fastapi.responses import JSONResponse
from blasto_sdk.adapters.fastapi import exception_handler

async def conflict(request, error):
    return JSONResponse({"detail": "Conflict"}, status_code=409)

app.add_exception_handler(ValueError, exception_handler(client, conflict))
```

The handler accepts sync or async delegates. Without one it returns a generic 500 response. Avoid attaching two reporting hooks to the same failure. Test both an uncaught error and a handled `ValueError`. Confirm the expected status codes and that request bodies never enter the payload. Remove the probe before deployment.
