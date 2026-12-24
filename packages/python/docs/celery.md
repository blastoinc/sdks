# Celery

Set up [the Python client](../README.md) in the worker environment. Keep a client local to each worker process and avoid starting network work before a process fork. Choose a signal for worker-wide reporting or a decorator for selected tasks.

## Task failure signal

In a module loaded by the worker, register the receiver once.

```python
from blasto_sdk.adapters.celery import connect_task_failure
from reporting import client

connect_task_failure(client)
```

The receiver uses `task_failure` and captures the task name and exception. Arguments, keyword arguments and task results are omitted.

## Task wrapper

For selected tasks, place `capture_task` inside the Celery task decorator.

```python
from celery import shared_task
from blasto_sdk.adapters.celery import capture_task
from reporting import client

@shared_task
@capture_task(client)
def import_orders():
    raise RuntimeError("Celery probe")
```

Run a test task and confirm it remains failed in Celery while one bug reaches intake. The wrapper re-raises the original exception, so retry attempts can also be reported. Prefer the signal if you only want task failures. Allow a bounded `client.flush(timeout=1)` at orderly worker shutdown when your worker lifecycle permits it.
