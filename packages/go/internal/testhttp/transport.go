// Package testhttp runs an HTTP handler in memory without binding a port.
package testhttp

import (
	"net/http"
	"net/http/httptest"
	"testing"
	"time"
)

type Transport func(http.ResponseWriter, *http.Request)

func (handler Transport) RoundTrip(request *http.Request) (*http.Response, error) {
	recorder := httptest.NewRecorder()
	defer request.Body.Close()
	handler(recorder, request)
	return recorder.Result(), nil
}
func Receive(t *testing.T, events <-chan string) string {
	t.Helper()
	select {
	case event := <-events:
		return event
	case <-time.After(2 * time.Second):
		t.Fatal("missing event")
		return ""
	}
}
