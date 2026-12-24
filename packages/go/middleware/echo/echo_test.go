package echo

import (
	"net/http"
	"testing"

	blasto "github.com/blastoinc/sdks/packages/go"
	"github.com/blastoinc/sdks/packages/go/internal/testhttp"
)

func TestMiddleware(t *testing.T) {
	events := make(chan string, 8)
	transport := testhttp.Transport(func(w http.ResponseWriter, r *http.Request) { events <- r.URL.Path })
	c := blasto.NewClient(blasto.Config{Endpoint: "https://tenant", Transport: transport, IntakeToken: "intake"})
	for _, code := range []int{204, 404, 502} {
		called := false
		if Handle(c, func() error { called = true; return nil }, func() int { return code }) != nil || !called {
			t.Fatal("next")
		}
	}
	if testhttp.Receive(t, events) != "/api/intake/telemetry" {
		t.Fatal("5xx")
	}
	if Handle(c, func() error { return http.ErrAbortHandler }, nil) != http.ErrAbortHandler || testhttp.Receive(t, events) != "/api/intake/telemetry" {
		t.Fatal("error propagation")
	}
}
