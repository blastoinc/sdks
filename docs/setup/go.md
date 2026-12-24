# Go

[Setup and privacy](part2-index.md) · [Module](../../packages/go/)

## 1. Add the module

Use Go 1.21 or newer. From your application's module directory, point Go at the checkout.

~~~sh
go mod edit -replace github.com/blastoinc/sdks/packages/go=../sdks/packages/go
go mod edit -require github.com/blastoinc/sdks/packages/go@v0.0.0
~~~

Import the module as `blasto`. Create one client at startup. The default timeout is two seconds.
Set a smaller positive `Timeout` in `blasto.Config` if your job has a tighter deadline.

~~~go
import (
    "context"
    "errors"
    "os"
    blasto "github.com/blastoinc/sdks/packages/go"
)

func reports() {
    client := blasto.NewClient(blasto.Config{
        Endpoint: os.Getenv("BLASTO_CORE_URL"),
        IntakeToken: os.Getenv("BLASTO_INTAKE_KEY"),
    })
    ctx := context.Background()
    client.CaptureError(ctx, errors.New("preview failed"))
    client.SubmitBug(ctx, blasto.BugReport{Title: "Empty preview", Description: "Open a draft"})
    client.SubmitFeatureRequest(ctx, blasto.FeatureRequest{Title: "Preview", Description: "Add zoom"})
}
~~~

Direct calls return a delivery boolean and wait up to the deadline. `Capture` also accepts a `TelemetryEvent` with JSON context.
Use `ReportError` for background reporting. The client drops excess work when its 16 concurrent slots are occupied.

## 2. Install one HTTP adapter

For `net/http`, wrap the handler passed to your server.

~~~go
handler := blasto.HTTPMiddleware(client)(mux)
~~~

The wrapper captures 5xx status codes. It recovers panics and writes a generic 500 when the response has not started.
Response capture excludes request headers and bodies. Chi accepts the same wrapper via `router.Use(blasto.HTTPMiddleware(client))`
or `router.Use(blastochi.Middleware(client))` with `blastochi` imported from the module's `middleware/chi`.

For other frameworks, import the corresponding subpackage under `github.com/blastoinc/sdks/packages/go/middleware/`.
The structural adapters run the next handler once, report failures and pass panics back to your recovery middleware.
Register recovery outside the adapter. Use the framework already installed in your app.

### Gin

~~~go
import (
    "github.com/gin-gonic/gin"
    blasto "github.com/blastoinc/sdks/packages/go"
    blastogin "github.com/blastoinc/sdks/packages/go/middleware/gin"
)

func intake(client *blasto.Client) gin.HandlerFunc {
    return func(c *gin.Context) {
        blastogin.Handle(client, c, c.Writer.Status)
    }
}
// Register with router.Use(intake(client)) before routes.
~~~

### Echo v4

Import `github.com/labstack/echo/v4` as `echo` and `middleware/echo` as `blastoecho`.
The closure reads the response status after the call. An error is returned to Echo unchanged.

~~~go
e.Use(func(next echo.HandlerFunc) echo.HandlerFunc {
    return func(c echo.Context) error {
        return blastoecho.Handle(client, func() error { return next(c) },
            func() int { return c.Response().Status })
    }
})
~~~

### Fiber v2

Import `github.com/gofiber/fiber/v2` as `fiber` and `middleware/fiber` as `blastofiber`.

~~~go
app.Use(func(c *fiber.Ctx) error {
    return blastofiber.Handle(client, c, func() int { return c.Response().StatusCode() })
})
~~~

## 3. Test

Run `cd packages/go && go test -v ./...` from the SDK checkout. The suite uses in-memory HTTP handlers.
Inject a test `http.RoundTripper` through `Config.Transport` for application tests.
Return 503 from one application route and confirm the caller still sees 503. Check that a 404 produces no status report.
Pass a sanitized error message with no request pointers if your framework reuses request objects.
