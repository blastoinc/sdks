from functools import wraps


def connect_task_failure(client, signal=None):
    if signal is None:
        from celery.signals import task_failure
        signal = task_failure

    def receiver(sender=None, exception=None, **kwargs):
        if exception is not None:
            client.capture_exception(exception, context={"task": getattr(sender, "name", None)})

    signal.connect(receiver, weak=False, dispatch_uid="blasto.task_failure")
    return receiver


def capture_task(client):
    def decorate(task):
        @wraps(task)
        def wrapped(*args, **kwargs):
            try:
                return task(*args, **kwargs)
            except Exception as error:
                client.capture_exception(error, context={"task": task.__name__})
                raise

        return wrapped
    return decorate
