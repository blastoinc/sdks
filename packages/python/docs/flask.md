# Flask

Follow [client setup](../README.md). Bind the extension to the app, or initialize it later in an app factory.

```python
from flask import Flask
from blasto_sdk.adapters.flask import Blasto
from reporting import client

app = Flask(__name__)
blasto = Blasto(client=client)
blasto.init_app(app)

@app.get("/probe")
def probe():
    raise RuntimeError("Flask probe")
```

This subscribes to `got_request_exception` for the current app. The short form is `Blasto(app, client=client)`. The extension is available as `app.extensions["blasto"]`.

If your app already uses a catch-all error handler, pass that function during initialization instead of the signal. Preserve HTTP exceptions in the delegate.

```python
from werkzeug.exceptions import HTTPException

def render_error(error):
    if isinstance(error, HTTPException):
        return error
    return {"detail": "Internal Server Error"}, 500

blasto.init_app(app, errorhandler=render_error)
```

Use only one initialization path per app. Make a test request with exception propagation disabled. Verify the application's 500 response and a single intake report. Never pass the Flask request object or session into context.
