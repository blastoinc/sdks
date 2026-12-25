import atexit
from dataclasses import dataclass, field
import json
import math
import os
import queue
import threading
import time
import traceback
from urllib.parse import urlsplit
from urllib.request import Request, HTTPRedirectHandler, build_opener
import weakref

from .redaction import Redactor


@dataclass(frozen=True)
class Config:
    core_url: str
    intake_key: str = field(repr=False)
    max_queue_size: int = 100
    drop_policy: str = "drop-oldest"
    max_per_minute: int = 60
    dedup_window: float = 5
    timeout: float = 1.5
    denylist: tuple[str, ...] = ()

    def __post_init__(self):
        url = urlsplit(self.core_url)
        if (url.scheme not in ("http", "https") or not url.hostname or
                url.username is not None or url.query or url.fragment or
                not self.intake_key or any(c.isspace() for c in self.intake_key)):
            raise ValueError("Invalid gateway configuration")
        if (self.drop_policy not in ("drop-oldest", "drop-newest") or
                not all(isinstance(n, int) and n > 0 for n in (self.max_queue_size, self.max_per_minute)) or
                not math.isfinite(self.timeout) or self.timeout <= 0 or
                not math.isfinite(self.dedup_window) or self.dedup_window < 0):
            raise ValueError("Invalid queue limits, drop policy or timeout")

    @classmethod
    def from_env(cls, **options):
        return cls(os.environ["BLASTO_CORE_URL"], os.environ["BLASTO_INTAKE_KEY"], **options)


class BackpressureQueue:
    """Protect admission and eviction as a single operation across producers."""

    def __init__(self, config: Config, clock=time.monotonic):
        self.config = config
        self.clock = clock
        self._items = queue.Queue(config.max_queue_size)
        self._lock = threading.Lock()
        self._seen = {}
        self._start = float("-inf")
        self._count = 0

    def push(self, item, fingerprint):
        with self._lock:
            now = self.clock()
            if now - self._start >= 60:
                self._start, self._count = now, 0
            if self._count >= self.config.max_per_minute:
                return False
            if now - self._seen.get(fingerprint, float("-inf")) < self.config.dedup_window:
                return False
            if self._items.full():
                if self.config.drop_policy == "drop-newest":
                    return False
                self._items.get_nowait()
                self._items.task_done()
            self._seen.pop(fingerprint, None)
            self._seen[fingerprint] = now
            if len(self._seen) > self.config.max_per_minute * 2:
                del self._seen[next(iter(self._seen))]
            self._count += 1
            self._items.put_nowait(item)
            return True

    def pop(self):
        with self._lock:
            try:
                item = self._items.get_nowait()
            except queue.Empty:
                return None
            self._items.task_done()
            return item


class _NoRedirects(HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


def _post(url, body, headers, timeout):
    request = Request(url, data=body, headers=headers, method="POST")
    with build_opener(_NoRedirects()).open(request, timeout=timeout):
        pass


def _shutdown(ref):
    client = ref()
    if client:
        client.flush()


class BlastoClient:
    def __init__(self, config: Config, transport=None):
        self.config = config
        self._redactor = Redactor(config.denylist, config.intake_key)
        self._queue = BackpressureQueue(config)
        self._transport = transport or _post
        self._lock = threading.Lock()
        self._idle = threading.Event()
        self._idle.set()
        atexit.register(_shutdown, weakref.ref(self))

    def report_bug(self, title, description=None, *, context=None):
        return self._enqueue("/api/intake/bugs", title, description, context)

    def submit_feature_request(self, title, description=None, *, context=None):
        return self._enqueue("/api/intake/feature-requests", title, description, context)

    def capture_exception(self, error, *, context=None):
        try:
            # Keep source lines and local values out of trace data.
            frames = traceback.StackSummary.extract(
                traceback.walk_tb(error.__traceback__), limit=-20, lookup_lines=False
            )
            stack = "\n".join(f"{f.name} {f.filename}:{f.lineno}" for f in frames)
            return self._enqueue("/api/intake/bugs", str(error) or type(error).__name__,
                                 None, context, {"type": type(error).__name__, "stack": stack})
        except Exception:
            return False

    def _enqueue(self, path, title, description, context, exception=None):
        try:
            if (not isinstance(title, str) or not title.strip() or
                    (description is not None and not isinstance(description, str)) or
                    (context is not None and not isinstance(context, dict))):
                return False
            report = {"title": title}
            if description is not None:
                report["description"] = description
            if exception:
                report["exception"] = exception
            if context is not None:
                report["context"] = context
            clean = self._redactor.redact(report)
            for key in ("context", "exception"):
                if key in clean and not isinstance(clean[key], dict):
                    del clean[key]
            body = json.dumps(clean, allow_nan=False, ensure_ascii=False).encode()
            if len(body) > 60000:
                return False
            with self._lock:
                if not self._queue.push((path, body), (path, clean["title"])):
                    return False
                if self._idle.is_set():
                    self._idle.clear()
                    try:
                        threading.Thread(target=self._drain, name="blasto", daemon=True).start()
                    except Exception:
                        self._idle.set()
                        self._queue.pop()
                        return False
            return True
        except Exception:
            return False

    def _drain(self):
        while True:
            with self._lock:
                item = self._queue.pop()
                if item is None:
                    self._idle.set()
                    return
            path, body = item
            try:
                self._transport(self.config.core_url.rstrip("/") + path, body, {
                    "Authorization": "Bearer " + self.config.intake_key,
                    "Content-Type": "application/json",
                }, self.config.timeout)
            except Exception:
                # A failed delivery must not stop the next report.
                continue

    def flush(self, timeout=None):
        """Wait at most timeout seconds for pending work, including in-flight HTTP."""
        return self._idle.wait(self.config.timeout if timeout is None else timeout)
