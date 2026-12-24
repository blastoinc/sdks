package chi

import (
	"net/http"
	"net/http/httptest"
	"testing"

	blasto "github.com/blastoinc/sdks/packages/go"
	"github.com/blastoinc/sdks/packages/go/internal/testhttp"
)

func TestMiddleware(t *testing.T) {
	events := make(chan string, 8)
	transport := testhttp.Transport(func(w http.ResponseWriter, r *http.Request) { events <- r.URL.Path })
	c := blasto.NewClient(blasto.Config{Endpoint: "https://tenant", Transport: transport, IntakeToken: "intake"})
	for _, code := range []int{204, 404, 502} {
		rr := httptest.NewRecorder()
		Middleware(c)(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) { w.WriteHeader(code) })).ServeHTTP(rr, httptest.NewRequest("GET", "/", nil))
		if rr.Code != code {
			t.Fatal(rr)
		}
	}
	if testhttp.Receive(t, events) != "/api/intake/telemetry" {
		t.Fatal("5xx")
	}

}
