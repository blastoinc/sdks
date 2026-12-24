def request_context(scope):
    return {"method": scope.get("method"), "route": getattr(scope.get("route"), "path", None)}


class BlastoMiddleware:
    def __init__(self, app, client):
        self.app = app
        self.client = client

    async def __call__(self, scope, receive, send):
        try:
            return await self.app(scope, receive, send)
        except Exception as error:
            if scope["type"] in ("http", "websocket"):
                self.client.capture_exception(error, context=request_context(scope))
            raise
