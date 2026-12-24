import inspect

from .starlette import BlastoMiddleware, request_context

__all__ = ["BlastoMiddleware", "exception_handler"]


def exception_handler(client, delegate=None):
    async def handle(request, error):
        client.capture_exception(error, context=request_context(request.scope))
        if delegate is None:
            from fastapi.responses import JSONResponse
            return JSONResponse({"detail": "Internal Server Error"}, status_code=500)
        result = delegate(request, error)
        return await result if inspect.isawaitable(result) else result

    return handle
