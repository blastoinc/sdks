import sys
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import Mock, AsyncMock

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from blasto_sdk.adapters import django, fastapi, starlette, flask, celery


class AdapterTests(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self.client = Mock()
        self.error = ValueError("broken")
        self.signal = Mock()

    def test_django(self):
        req = SimpleNamespace(method="GET", resolver_match=SimpleNamespace(route="orders/<id>"))
        middleware = django.BlastoMiddleware(lambda request: "ok", self.client)
        self.assertEqual(middleware(req), "ok")
        self.assertIsNone(middleware.process_exception(req, self.error))
        self.client.capture_exception.assert_called_with(self.error, context={"route": "orders/<id>", "method": "GET"})
        receiver = django.connect_signal(self.client, self.signal)
        self.signal.connect.assert_called_once()
        try:
            raise self.error
        except ValueError:
            receiver(None, req)
        self.assertEqual(self.client.capture_exception.call_count, 2)

    async def test_starlette_and_fastapi_propagate_errors(self):
        scope = {"type": "http", "method": "POST", "route": SimpleNamespace(path="/pay")}
        for adapter in (starlette, fastapi):
            app = AsyncMock(side_effect=self.error)
            with self.assertRaises(ValueError) as caught:
                await adapter.BlastoMiddleware(app, self.client)(scope, None, None)
            self.assertIs(caught.exception, self.error)
            self.client.capture_exception.assert_called_with(self.error, context={"method": "POST", "route": "/pay"})
        app = AsyncMock(return_value="response")
        self.assertEqual(await starlette.BlastoMiddleware(app, self.client)(scope, None, None), "response")

    async def test_fastapi_exception_handler(self):
        for delegate in (Mock(return_value=500), AsyncMock(return_value=500)):
            handler = fastapi.exception_handler(self.client, delegate)
            self.assertEqual(await handler(SimpleNamespace(scope={}), self.error), 500)
            delegate.assert_called_once()
        self.assertEqual(self.client.capture_exception.call_count, 2)

    def test_flask_extension(self):
        app = SimpleNamespace(extensions={}, register_error_handler=Mock())
        extension = flask.Blasto(client=self.client)
        extension.init_app(app, signal=self.signal)
        self.assertIs(app.extensions["blasto"], extension)
        self.signal.connect.call_args.args[0](app, exception=self.error)
        self.client.capture_exception.assert_called_with(self.error)
        extension.init_app(app, errorhandler=lambda error: "response")
        handler = app.register_error_handler.call_args.args[1]
        self.assertEqual(handler(self.error), "response")
        self.assertEqual(self.client.capture_exception.call_count, 2)

    def test_celery_signal_and_wrapper(self):
        receiver = celery.connect_task_failure(self.client, self.signal)
        receiver(SimpleNamespace(name="job"), exception=self.error, args=("secret",))
        self.client.capture_exception.assert_called_with(self.error, context={"task": "job"})

        @celery.capture_task(self.client)
        def task(fail):
            if fail:
                raise self.error
            return 42

        self.assertEqual(task(False), 42)
        with self.assertRaises(ValueError):
            task(True)
        self.client.capture_exception.assert_called_with(self.error, context={"task": "task"})
