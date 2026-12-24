// Package blasto reports sanitized telemetry and feedback to Blasto.
package blasto

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"regexp"
	"strings"
	"time"
)

type Config struct {
	Endpoint, IntakeToken string
	Timeout               time.Duration
	Transport             http.RoundTripper
}
type Client struct {
	config Config
	slots  chan struct{}
}

func NewClient(config Config) *Client {
	if config.Timeout <= 0 {
		config.Timeout = 2 * time.Second
	}
	if invalid.MatchString(config.IntakeToken) {
		config.IntakeToken = ""
	}
	config.Endpoint = strings.TrimRight(config.Endpoint, "/")
	return &Client{config, make(chan struct{}, 16)}
}

var invalid = regexp.MustCompile(`(?i)^(sk-|ghp_|akia|xai-)|[^a-zA-Z0-9._~+/=-]`)
var pattern = regexp.MustCompile(`(?i)bearer\s+[a-z0-9._~+/=-]+|(?:sk-|ghp_|akia|xai-)[a-z0-9_-]+|eyj[a-z0-9_-]*\.[a-z0-9_-]+\.[a-z0-9_-]+|[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}|[0-9]{3}[- ][0-9]{2}[- ][0-9]{4}|(?:[0-9][ -]?){12,18}[0-9]|[0-9]{9}`)
var sensitive = regexp.MustCompile(`(?i)password|passwd|secret|token|api_key|apikey|authorization|cookie|set-cookie|credit_card|ssn|api-key|credit-card|creditcard`)

const Mask = "[REDACTED]"

func RedactString(s string) string { return pattern.ReplaceAllString(s, Mask) }
func RedactHeaders(h http.Header) http.Header {
	out := make(http.Header)
	for k, vs := range h {
		if sensitive.MatchString(k) {
			out[k] = []string{Mask}
			continue
		}
		for _, v := range vs {
			out[k] = append(out[k], RedactString(v))
		}
	}
	return out
}
func scrub(v any) any {
	switch x := v.(type) {
	case map[string]any:
		out := map[string]any{}
		for k, y := range x {
			if sensitive.MatchString(k) {
				out[RedactString(k)] = Mask
			} else {
				out[RedactString(k)] = scrub(y)
			}
		}
		return out
	case []any:
		for i, y := range x {
			x[i] = scrub(y)
		}
	case string:
		return RedactString(x)
	case json.Number:
		if pattern.MatchString(string(x)) {
			return Mask
		}
	}
	return v
}

// RedactValue returns a sanitized JSON copy, or nil for unsupported input.
func RedactValue(v any) (result any) {
	defer func() { recover() }()
	b, err := json.Marshal(v)
	if err != nil {
		return nil
	}
	dec := json.NewDecoder(bytes.NewReader(b))
	dec.UseNumber()
	var value any
	if dec.Decode(&value) != nil {
		return nil
	}
	return scrub(value)
}

type TelemetryEvent struct {
	Message string         `json:"message"`
	Context map[string]any `json:"context,omitempty"`
}
type BugReport struct {
	Title       string         `json:"title"`
	Description string         `json:"description"`
	Context     map[string]any `json:"context,omitempty"`
}
type FeatureRequest BugReport

func (c *Client) CaptureError(ctx context.Context, err error) bool {
	return c.send(ctx, "telemetry", func() any { return TelemetryEvent{Message: err.Error()} })
}
func (c *Client) CapturePanic(ctx context.Context, v any) bool {
	return c.send(ctx, "telemetry", func() any { return TelemetryEvent{Message: fmt.Sprint("panic: ", v)} })
}
func (c *Client) Capture(ctx context.Context, event TelemetryEvent) bool {
	return c.send(ctx, "telemetry", func() any { return event })
}
func (c *Client) SubmitBug(ctx context.Context, b BugReport) bool {
	return c.send(ctx, "bugs", func() any { return b })
}
func (c *Client) SubmitFeatureRequest(ctx context.Context, f FeatureRequest) bool {
	return c.send(ctx, "feature-requests", func() any { return f })
}

// A bounded worker also isolates custom serializers and transports that ignore cancellation.
func (c *Client) send(parent context.Context, path string, build func() any) bool {
	return c.dispatch(parent, path, build, true)
}

// ReportError and ReportPanic let middleware return without waiting for HTTP.
func (c *Client) ReportError(err error) {
	c.dispatch(context.Background(), "telemetry", func() any { return TelemetryEvent{Message: err.Error()} }, false)
}
func (c *Client) ReportPanic(v any) {
	c.dispatch(context.Background(), "telemetry", func() any { return TelemetryEvent{Message: fmt.Sprint("panic: ", v)} }, false)
}
func (c *Client) dispatch(parent context.Context, path string, build func() any, wait bool) (ok bool) {
	defer func() { recover() }()
	if c == nil || c.config.IntakeToken == "" {
		return false
	}
	if parent == nil {
		return false
	}
	select {
	case c.slots <- struct{}{}:
	default:
		return false
	}
	ctx, cancel := context.WithTimeout(parent, c.config.Timeout)
	done := make(chan bool, 1)
	go func() {
		defer cancel()
		success := false
		defer func() { recover(); <-c.slots; done <- success }()
		data := RedactValue(build())
		if data == nil {
			return
		}
		b, e := json.Marshal(data)
		if e != nil {
			return
		}
		req, e := http.NewRequestWithContext(ctx, "POST", c.config.Endpoint+"/api/intake/"+path, bytes.NewReader(b))
		if e != nil || req.URL.Host == "" || (req.URL.Scheme != "http" && req.URL.Scheme != "https") || req.URL.User != nil || req.URL.RawQuery != "" || req.URL.Fragment != "" {
			return
		}
		req.Header.Set("Content-Type", "application/json")
		req.Header.Set("Authorization", "Bearer "+c.config.IntakeToken)
		client := http.Client{Transport: c.config.Transport, CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}
		res, e := client.Do(req)
		if e != nil {
			return
		}
		defer res.Body.Close()
		success = res.StatusCode >= 200 && res.StatusCode < 300
	}()
	if !wait {
		return true
	}
	select {
	case ok = <-done:
		return ok
	case <-ctx.Done():
		select {
		case ok = <-done:
			return ok
		default:
			return false
		}
	}
}
