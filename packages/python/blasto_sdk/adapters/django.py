import sys


def capture(client, request, error):
    route = getattr(getattr(request, "resolver_match", None), "route", None)
    if error is not None:
        client.capture_exception(error, context={"method": getattr(request, "method", None), "route": route})


class BlastoMiddleware:
    def __init__(self, get_response, client=None):
        if client is None:
            from django.conf import settings
            client = settings.BLASTO_CLIENT
        self.client = client
        self.get_response = get_response

    def __call__(self, request):
        return self.get_response(request)

    def process_exception(self, request, exception):
        capture(self.client, request, exception)
        return None


def connect_signal(client, signal=None):
    if signal is None:
        from django.core.signals import got_request_exception
        signal = got_request_exception

    def receiver(sender, request, **kwargs):
        capture(client, request, kwargs.get("exception") or sys.exc_info()[1])

    signal.connect(receiver, weak=False, dispatch_uid="blasto.got_request_exception")
    return receiver
