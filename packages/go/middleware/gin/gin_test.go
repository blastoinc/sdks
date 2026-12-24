package gin

import (
	"net/http"
	"testing"

	blasto "github.com/blastoinc/sdks/packages/go"
	"github.com/blastoinc/sdks/packages/go/internal/testhttp"
)

type chain struct{ called bool }

func (x *chain) Next() { x.called = true }
func TestMiddleware(t *testing.T) {
	events := make(chan string, 8)
	transport := testhttp.Transport(func(w http.ResponseWriter, r *http.Request) { events <- r.URL.Path })
	c := blasto.NewClient(blasto.Config{Endpoint: "https://tenant", Transport: transport, IntakeToken: "intake"})
	for _, code := range []int{204, 404, 502} {
		x := &chain{}
		Handle(c, x, func() int { return code })
		if !x.called {
			t.Fatal("next")
		}
	}
	if testhttp.Receive(t, events) != "/api/intake/telemetry" {
		t.Fatal("5xx")
	}

}
