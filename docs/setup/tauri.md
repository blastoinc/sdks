# Tauri

[Setup and privacy](part2-index.md) · [Rust wrapper](../../packages/desktop/tauri/) · [JavaScript helper](../../packages/desktop/tauri/guest-js/)

## 1. Add the local crates and frontend package

Use an existing Tauri 2 application. From a typical `app/src-tauri/Cargo.toml` add the dependency below,
adjusting the relative path to your checkout. The wrapper re-exports the Rust SDK.

~~~toml
[dependencies]
blasto-tauri = { path = "../../sdks/packages/desktop/tauri" }
~~~

From `app` run `npm install ../sdks/packages/desktop/tauri/guest-js`.
Keep the intake token and the configured HTTPS client in Rust. The guest accepts only an invoke function.

## 2. Register the plugin

Construct the client using the [Rust HTTPS transport example](rust.md).
You can use `blasto_tauri::{BlastoClient, Transport}` for those imports.
The built-in HTTP transport is for a local test listener. It cannot open TLS connections.
Provide a scoped intake token intended for desktop clients.

~~~rust
use blasto_tauri::{BlastoClient, BlastoPlugin};

fn builder(intake: BlastoClient) -> tauri::Builder<tauri::Wry> {
    let plugin = BlastoPlugin(intake);
    plugin.install_panic_hook();
    tauri::Builder::default().plugin(blasto_tauri::blasto_plugin!(plugin))
}
~~~

Use the returned builder with your existing `.run(tauri::generate_context!())`.
Install the hook once. It chains the previous handler and queues a sanitized panic without waiting.
The plugin registers `plugin:blasto|submit`. It runs the bounded client call on a blocking worker,
accepts only `error`, `bug` and `feature`, and returns a boolean.

Restrict command access to trusted local windows. Check your Tauri app's capabilities and command permissions
when adding the plugin. Use the app's normal permission review process before allowing any remote content.
For an app using an existing command layer, the same logic is available as
`plugin.command(kind, title, description)`. Run that synchronous function off the UI thread.

## 3. Use the frontend

~~~js
import { invoke } from "@tauri-apps/api/core";
import { createBlasto } from "@blastoinc/tauri";

const intake = createBlasto(invoke);
await intake.captureError(new Error("Preview failed"));
await intake.submitBug("Blank preview", "Open a draft");
await intake.submitFeatureRequest("Preview", "Add zoom");
~~~

The guest redacts strings before IPC and the Rust sender redacts again before delivery.
The default guest wait is 2500 ms. Pass a second numeric argument to `createBlasto` for a different deadline.
Resolve false by keeping feedback editable. A guest timeout may occur while Rust is still finishing a request.
Avoid automatic retries that might duplicate reports.

## 4. Verify

Run `cargo test --offline` from `packages/desktop/tauri` and `node --test` inside `guest-js`.
These tests use a fake transport and invoke stub. Build your Tauri app to compile the plugin macro against its runtime.
Test the actual capability configuration with a trusted local window and a synthetic report.
If every submission returns false, verify registration, the plugin command name, permissions and TLS transport in that order.
