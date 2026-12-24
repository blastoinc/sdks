package blasto

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/blastoinc/sdks/packages/go/internal/testhttp"
)

func TestRedaction(t *testing.T) {
	for _, s := range []string{"a@b.co", "111-22-3333", "4111 1111 1111 1111", "4111111111111111", "Bearer something", "eyJhbGciOiJI.abc.defgh", "sk-sample", "xai-example", "eyJabc.de.fg", "ghp_example", "AKIAEXAMPLE"} {
		if RedactString(s) != Mask {
			t.Error(s)
		}
	}
	h := http.Header{"Set-Cookie": {"raw"}, "User-Agent": {"a@b.co"}}
	got := RedactHeaders(h)
	if got.Get("Set-Cookie") != Mask || got.Get("User-Agent") != Mask || h.Get("Set-Cookie") != "raw" {
		t.Fatal(got)
	}
	for _, k := range strings.Split("password|passwd|secret|token|api_key|apikey|authorization|cookie|set-cookie|credit_card|ssn", "|") {
		if RedactValue(map[string]any{k: []string{"raw"}}).(map[string]any)[k] != Mask {
			t.Error(k)
		}
	}
}
func TestRequests(t *testing.T) {
	seen := make(chan string, 8)
	transport := testhttp.Transport(func(w http.ResponseWriter, r *http.Request) {
		data, _ := io.ReadAll(r.Body)
		if r.Method != "POST" || r.Header.Get("Authorization") != "Bearer intake" || r.Header.Get("Content-Type") != "application/json" || !json.Valid(data) || strings.Contains(string(data), "leak") || !strings.Contains(string(data), Mask) {
			t.Errorf("bad request %s", data)
		}
		seen <- r.URL.Path
		w.WriteHeader(202)
	})
	c := NewClient(Config{Endpoint: "https://tenant/", Transport: transport, IntakeToken: "intake"})
	ctx := context.Background()
	if !c.CaptureError(ctx, errors.New("leak@abc.org")) || !c.Capture(ctx, TelemetryEvent{"event", map[string]any{"nested": []any{map[string]any{"Authorization": "leak"}}}}) || !c.SubmitBug(ctx, BugReport{Title: "ghp_leak"}) || !c.SubmitFeatureRequest(ctx, FeatureRequest{Description: "sk-leak"}) {
		t.Fatal("dispatch")
	}
	for _, p := range []string{"telemetry", "telemetry", "bugs", "feature-requests"} {
		if testhttp.Receive(t, seen) != "/api/intake/"+p {
			t.Fatal(p)
		}
	}
}

type roundTrip func(*http.Request) (*http.Response, error)

func (f roundTrip) RoundTrip(r *http.Request) (*http.Response, error) { return f(r) }
func TestFailOpen(t *testing.T) {
	for _, status := range []int{302, 400, 503, -1, -2, -3} {
		code := status // A timed-out transport can outlive this iteration on Go 1.21.
		c := NewClient(Config{Endpoint: "http://localhost", IntakeToken: "intake", Timeout: 30 * time.Millisecond, Transport: roundTrip(func(r *http.Request) (*http.Response, error) {
			switch code {
			case -1:
				panic("hook")
			case -2:
				<-r.Context().Done()
				return nil, r.Context().Err()
			case -3:
				return nil, errors.New("offline")
			}
			return &http.Response{StatusCode: code, Body: http.NoBody}, nil
		})})
		if c.Capture(context.Background(), TelemetryEvent{}) {
			t.Error(code)
		}
	}
	c := NewClient(Config{Endpoint: "http://localhost", IntakeToken: "intake", Transport: roundTrip(func(*http.Request) (*http.Response, error) { t.Error("unexpected request"); return nil, nil })})
	if c.Capture(context.Background(), TelemetryEvent{"bad", map[string]any{"x": make(chan int)}}) {
		t.Error("serialization")
	}
	c.Observe(func() int { panic("bad hook") })
}
func TestHTTPMiddleware(t *testing.T) {
	seen := make(chan string, 4)
	c := NewClient(Config{Endpoint: "http://localhost", IntakeToken: "intake", Transport: roundTrip(func(r *http.Request) (*http.Response, error) {
		b, _ := io.ReadAll(r.Body)
		seen <- string(b)
		return &http.Response{StatusCode: 204, Body: http.NoBody}, nil
	})})
	for _, code := range []int{200, 404, 503, 500} {
		rr := httptest.NewRecorder()
		HTTPMiddleware(c)(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			if code == 500 {
				panic("a@b.co")
			}
			w.WriteHeader(code)
		})).ServeHTTP(rr, httptest.NewRequest("GET", "/", nil))
		if rr.Code != code || strings.Contains(rr.Body.String(), "a@b.co") {
			t.Fatal(rr)
		}
	}
	both := testhttp.Receive(t, seen) + testhttp.Receive(t, seen)
	if !strings.Contains(both, "503") || !strings.Contains(both, Mask) {
		t.Fatal("events")
	}
}
