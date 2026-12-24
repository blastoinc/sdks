# Rust

[Setup and privacy](part2-index.md) · [Crate](../../packages/rust/)

## 1. Add the crate

Use Rust 1.81 or later. In the application's `Cargo.toml` add a local dependency.

~~~toml
[dependencies]
blasto-sdk = { path = "../sdks/packages/rust" }
~~~

The included standard library transport speaks HTTP/1.1 over TCP. Use it for a local mock listener with synthetic data.
It rejects HTTPS URLs. For a tenant HTTPS URL supply your application's TLS-capable transport as shown below.
There is no automatic downgrade.

## 2. Connect your HTTPS client

Implement `Transport` with the HTTPS library already used by your host. The following example assumes a host with
`reqwest` blocking support and TLS enabled. The SDK calls it on a dedicated thread. Keep certificate validation on, disable redirects
and return the response status. Avoid logging errors that include credentials.

~~~rust
use blasto_sdk::{BlastoClient, Transport};
use std::{io, time::Duration};

struct Https(reqwest::blocking::Client);

impl Transport for Https {
    fn post(&self, url: &str, token: &str, json: &str, timeout: Duration) -> io::Result<u16> {
        let response = self.0.post(url)
            .bearer_auth(token)
            .header("Content-Type", "application/json")
            .body(json.to_owned())
            .timeout(timeout)
            .send().map_err(io::Error::other)?;
        Ok(response.status().as_u16())
    }
}

fn configured(endpoint: &str, token: &str) -> Result<BlastoClient, reqwest::Error> {
    let http = reqwest::blocking::Client::builder()
        .redirect(reqwest::redirect::Policy::none()).https_only(true).build()?;
    Ok(BlastoClient::with_transport(endpoint, token, Https(http), Duration::from_secs(2)))
}
~~~

Construct the host's blocking client outside an async runtime. Read the two [runtime settings](part2-index.md) once.
Handle a construction failure by leaving capture disabled. For a loopback fixture, `BlastoClient::new("http://127.0.0.1:8080", "intake")` works without any crate dependencies.

## 3. Send events

~~~rust
client.install_panic_hook();
client.report("preview failed");
client.capture_error("import failed");
client.capture_panic("recovered worker panic");
client.submit_bug("Empty preview", "Open a draft");
client.submit_feature_request("Preview", "Add zoom");
~~~

Install the panic hook once. It chains the previous hook and enqueues without waiting.
`report` returns queue admission. The bounded sender can drop work when full.
The other calls wait for the HTTP result up to the timeout, so use a blocking worker for those calls in async apps.
For structured context use `capture(message, Value::Object(fields))` with a `BTreeMap<String, Value>`.
The crate also exports `redact_value`, `redact_string` and `redact_headers`.

## 4. Choose a framework

The macros expand in the host crate using its framework dependency. Each observes 5xx responses.
Use explicit helpers for errors you handle before producing a response. Avoid reporting the same failure twice.

- For Axum with `middleware::Next` and `extract::Request`, wrap a router with `router.layer(blasto_sdk::axum_layer!(client))`.
  Call `blasto_sdk::adapters::axum::capture_error(&client, err)` in a custom rejection handler.
- For Actix Web with `middleware::from_fn`, use `App::new().wrap(blasto_sdk::actix_middleware!(client))` inside the app factory.
  The wrapper observes errors and statuses. `adapters::actix::capture_error` handles manually caught errors.
- For Rocket 0.5, use `rocket::build().attach(blasto_sdk::rocket_fairing!(client))`.
  In a custom catcher, `blasto_sdk::adapters::rocket::capture_catcher(&client, 503)` observes a server error.

## 5. Test

Run `cd packages/rust && cargo test --offline`. The tests exercise redaction, the hook, adapter helpers, timeout behavior and HTTP framing.
The TCP fixture needs permission to bind loopback. A separate in-memory wire test runs even when binding is denied.
Compile the macro you selected in your host and return a synthetic 503 to verify your framework version and registration order.
