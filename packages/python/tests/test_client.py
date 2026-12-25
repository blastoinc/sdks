import json
import os
import sys
import threading
import unittest
from pathlib import Path
from unittest.mock import Mock, patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from blasto_sdk import BlastoClient, Config, BackpressureQueue, Redactor
from blasto_sdk.client import _post, _NoRedirects


def config(**kwargs):
    return Config("https://example.test/tenant/", "test-key", **kwargs)


class CoreTests(unittest.TestCase):
    def test_env_and_invalid_configuration(self):
        with patch.dict(os.environ, BLASTO_CORE_URL="https://example.test", BLASTO_INTAKE_KEY="never-log"):
            self.assertNotIn("never-log", repr(Config.from_env()))
        for opts in ({"max_queue_size": 0}, {"drop_policy": "other"}, {"timeout": float("inf")},
                     {"dedup_window": -1}, {"max_per_minute": -2}):
            with self.assertRaises(ValueError):
                config(**opts)
        for url in ("http://name:pass@host/", "file:///etc", "https://example.test?bad"):
            with self.assertRaises(ValueError):
                Config(url, "key")

    def test_nested_redaction(self):
        original = {
            "list": [{"X-Api-Key": "sample", "customerId": "alice", "password": "unsafe",
                      "auth": "raw", "set-cookie": "session", "card": 4111111111111111}],
            "test@site.example": "raw@site.test\n123-45-6789\n4111 1111 1111 1111",
            "text": "sk-live123456\nBearer token123\nAPI_KEY=demo\nCookie: value; id=123\npassword: two words",
            "safe": True,
        }
        redactor = Redactor(["customer-id"])
        clean = redactor.redact(original)
        self.assertTrue(clean["safe"])
        self.assertEqual(original["list"][0]["customerId"], "alice")
        self.assertNotRegex(json.dumps(clean), r"@|6789|4111|alice|sample|unsafe|raw|session|live123|token123|demo|id=123|two words")
        original["self"] = original
        self.assertIn("[REDACTED]", json.dumps(redactor.redact(original)))

    def test_drop_policies(self):
        for policy in ("drop-oldest", "drop-newest"):
            queue = BackpressureQueue(config(max_queue_size=1, drop_policy=policy))
            self.assertTrue(queue.push("a", "first"))
            self.assertEqual(queue.push("b", "second"), policy == "drop-oldest")
            self.assertEqual(queue.pop(), "b" if policy == "drop-oldest" else "a")
            self.assertIsNone(queue.pop())

    def test_dedup_and_rate_window(self):
        clock = Mock(side_effect=[0, 1, 5, 10, 60])
        q = BackpressureQueue(config(max_per_minute=2), clock)
        self.assertTrue(q.push(1, "a"))
        self.assertFalse(q.push(2, "a"))
        self.assertTrue(q.push(3, "a"))
        self.assertFalse(q.push(4, "b"))
        self.assertTrue(q.push(5, "b"))

    def test_delivery_snapshot_and_errors(self):
        transport = Mock(side_effect=[OSError("offline"), None, None])
        with patch("blasto_sdk.client.atexit.register") as register:
            client = BlastoClient(config(denylist=("owner",)), transport)
            register.assert_called_once()
        data = {"owner": "bob", "step": 2}
        self.assertTrue(client.report_bug("test", "test-key", context=data))
        data["step"] = 3
        self.assertFalse(client.report_bug("test"))
        self.assertTrue(client.submit_feature_request("test"))
        try:
            raise RuntimeError("private@host.test")
        except RuntimeError as error:
            self.assertTrue(client.capture_exception(error))
        self.assertTrue(client.flush())
        self.assertEqual(transport.call_count, 3)
        for index, path in enumerate(("bugs", "feature-requests", "bugs")):
            url, body, headers, timeout = transport.call_args_list[index].args
            self.assertEqual(url, "https://example.test/tenant/api/intake/" + path)
            self.assertEqual(headers["Authorization"], "Bearer test-key")
            self.assertEqual(timeout, 1.5)
            self.assertNotRegex(body.decode(), "test-key|bob|private@")
            if index == 0:
                self.assertEqual(json.loads(body)["context"]["step"], 2)
            if index == 2:
                self.assertEqual(json.loads(body)["exception"]["type"], "RuntimeError")

    def test_fire_and_forget_and_bounded_flush(self):
        entered, release = threading.Event(), threading.Event()
        seen = []

        def blocked(url, body, headers, timeout):
            seen.append(json.loads(body)["title"])
            entered.set()
            release.wait(2)

        client = BlastoClient(config(max_queue_size=1), blocked)
        try:
            self.assertTrue(client.report_bug("in-flight"))
            self.assertTrue(entered.wait(1))
            self.assertTrue(client.report_bug("evicted"))
            self.assertTrue(client.report_bug("last"))
            self.assertFalse(client.flush(0.01))
        finally:
            release.set()
        self.assertTrue(client.flush())
        self.assertEqual(seen, ["in-flight", "last"])

    def test_bad_data_and_start_failure(self):
        client = BlastoClient(config(), Mock())
        self.assertFalse(client.report_bug(""))
        self.assertFalse(client.report_bug("bad", context={"num": float("nan")}))
        self.assertFalse(client.report_bug("huge", context={"strings": ["x" * 7000] * 10}))
        with patch("threading.Thread.start", side_effect=RuntimeError()):
            self.assertFalse(client.report_bug("no threads"))
        self.assertTrue(client.flush(0))

    @patch("blasto_sdk.client.build_opener")
    def test_urllib_transport(self, opener):
        _post("https://example.test/api/intake/bugs", b"{}", {"Authorization": "Bearer abc"}, 0.5)
        handler = opener.call_args.args[0]
        self.assertIsInstance(handler, _NoRedirects)
        self.assertIsNone(handler.redirect_request())
        call = opener.return_value.open.call_args
        request = call.args[0]
        self.assertEqual(request.get_method(), "POST")
        self.assertEqual(request.data, b"{}")
        self.assertEqual(request.get_header("Authorization"), "Bearer abc")
        self.assertEqual(call.kwargs["timeout"], 0.5)
