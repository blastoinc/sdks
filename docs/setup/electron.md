# Electron

[Setup and privacy](part2-index.md) · [Package](../../packages/desktop/electron/)

## 1. Configure the main process

Run `npm install ../sdks/packages/desktop/electron` in the app directory.
Use a main process with global `fetch` or inject a compatible sender. Keep the tenant settings in the main process.
Use a token approved for distributed clients. Leave Node integration disabled in the renderer.

~~~js
const { app, ipcMain, BrowserWindow } = require("electron");
const path = require("node:path");
const sdk = require("@blastoinc/electron-sdk");
const client = sdk.createClient({
  endpoint: process.env.BLASTO_CORE_URL,
  intakeToken: process.env.BLASTO_INTAKE_KEY,
});

let win;
const stop = sdk.installMain(client, {
  app, ipcMain,
  allowSender(event) {
    return !!win && !win.isDestroyed() &&
      event.sender === win.webContents &&
      event.senderFrame === win.webContents.mainFrame &&
      event.senderFrame.url === "app://local/index.html";
  },
});
app.whenReady().then(() => {
  win = new BrowserWindow({
    webPreferences: {
      contextIsolation: true, nodeIntegration: false,
      preload: path.join(__dirname, "preload.js"),
    },
  });
  win.loadURL("app://local/index.html");
});
app.once("will-quit", stop);
~~~

Replace the sample URL in both places with the exact trusted document served by your app.
Register any custom scheme in the host first. IPC reporting requires an explicit sender check.
Never allow arbitrary navigation targets. When using several windows, verify each sender and its main frame.

The main hooks observe uncaught exceptions, unhandled rejections and `render-process-gone`.
Keep your existing fatal error and shutdown policy. The main process uses `uncaughtExceptionMonitor` to preserve Node's default exception handling.
Call `stop()` on teardown to remove the listeners.

## 2. Expose the narrow preload bridge

~~~js
const { contextBridge, ipcRenderer } = require("electron");
const { exposeBridge } = require("@blastoinc/electron-sdk");
exposeBridge(contextBridge, ipcRenderer);
~~~

Bundle the SDK into the preload for a sandboxed renderer. Leave `electron` as an external import.
Only `window.blasto.report(message)` crosses the bridge. Do not expose raw IPC, the client or the token.

## 3. Register renderer errors

In the renderer bundle install the browser hooks once. Call the returned function on teardown.

~~~js
import { installRenderer } from "@blastoinc/electron-sdk";
const restore = installRenderer(window);
window.addEventListener("pagehide", restore, { once: true });
~~~

The wrapper chains the previous `window.onerror` handler and also observes unhandled promise rejections.
For an isolated integration test call `window.blasto.report("Preview failed")` from the trusted frame.
If no report arrives check the preload bundle and `allowSender` first.

## 4. Send feedback in the main process

~~~js
await client.captureError(new Error("Preview failed"));
await client.submitFeatureRequest("Preview", "Add zoom");
const sent = await sdk.submitWindowFeedback(client, {
  kind: "bug", title: "Blank preview", description: "Open a draft",
  includeScreenshot: userConsented,
}, win);
~~~

These calls belong in an async handler. `userConsented` should reflect a fresh opt-in.
`capturePage()` captures the window contents. Hide sensitive content before invoking it or use
`client.submitBug(title, details)` for a text-only report. Do not accept a window identifier from untrusted IPC.

## 5. Test

Run `cd packages/desktop/electron && node --test` with Node 22.
Tests simulate the app, IPC, a renderer and screenshot capture without launching Electron.
Check in the packaged app that an untrusted frame cannot submit and closing a window removes any per-window listeners.
