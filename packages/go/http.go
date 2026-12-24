package blasto

import (
	"context"
	"fmt"
	"net/http"
)

type statusWriter struct {
	http.ResponseWriter
	status int
}

func (w *statusWriter) Unwrap() http.ResponseWriter { return w.ResponseWriter }
func (w *statusWriter) WriteHeader(n int) {
	if w.status == 0 && (n >= 200 || n == 101) {
		w.status = n
	}
	w.ResponseWriter.WriteHeader(n)
}
func (w *statusWriter) Write(p []byte) (int, error) {
	if w.status == 0 {
		w.status = 200
	}
	return w.ResponseWriter.Write(p)
}
func (c *Client) CaptureStatus(ctx context.Context, status int) {
	if status >= 500 && status < 600 {
		c.dispatch(context.WithoutCancel(ctx), "telemetry", func() any { return TelemetryEvent{Message: fmt.Sprintf("HTTP %d", status)} }, false)
	}
}

// Observe runs an optional framework status hook without affecting the response.
func (c *Client) Observe(status func() int) {
	defer func() { recover() }()
	c.CaptureStatus(context.Background(), status())
}
func HTTPMiddleware(c *Client) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			out := &statusWriter{ResponseWriter: w}
			defer func() {
				if v := recover(); v != nil {
					c.ReportPanic(v)
					if out.status == 0 {
						http.Error(w, "Internal Server Error", 500)
					}
					return
				}
				c.CaptureStatus(r.Context(), out.status)
			}()
			next.ServeHTTP(out, r)
		})
	}
}
