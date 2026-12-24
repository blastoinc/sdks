"use strict";
const { notify, safely, bounded, ...sdk } = require("./client");
const channel = "blasto:renderer-error";
function listen(target, event, handler, cleanup) {
  safely(() => {
    target.on(event, handler);
    cleanup.push(() => target.removeListener(event, handler));
  });
}
function installMain(
  client,
  { app, ipcMain, process: runtime = globalThis.process, allowSender } = {},
) {
  const cleanup = [];
  const report = (err) => notify(() => client.captureError(err));
  // Observe fatal errors without changing Node's default shutdown behavior.
  const fatalEvent = runtime === globalThis.process ? "uncaughtExceptionMonitor" : "uncaughtException";
  listen(runtime, fatalEvent, report, cleanup);
  listen(runtime, "unhandledRejection", report, cleanup);
  listen(
    app,
    "render-process-gone",
    (_event, _contents, details) =>
      notify(() =>
        client.captureError("render-process-gone", {
          reason: details.reason,
          exitCode: details.exitCode,
        }),
      ),
    cleanup,
  );
  listen(
    ipcMain,
    channel,
    (event, message) =>
      notify(() => {
        if (allowSender?.(event) === true && typeof message === "string")
          return client.captureError(message.slice(0, 8192));
      }),
    cleanup,
  );
  return () => {
    for (const fn of cleanup.splice(0)) notify(fn);
  };
}
function exposeBridge(contextBridge, ipcRenderer) {
  safely(() =>
    contextBridge.exposeInMainWorld("blasto", {
      report: (message) =>
        notify(() =>
          ipcRenderer.send(channel, sdk.redactString(message).slice(0, 8192)),
        ),
    }),
  );
}
function installRenderer(win = globalThis) {
  const old = safely(() => win.onerror);
  function report(error) {
    notify(() => win.blasto.report(String(error?.message ?? error)));
  }
  function onerror(...args) {
    report(args[4] ?? args[0]);
    return safely(() => old?.apply(win, args));
  }
  const rejection = (e) => notify(() => report(e.reason));
  safely(() => {
    win.onerror = onerror;
  });
  safely(() => win.addEventListener("unhandledrejection", rejection));
  return () => {
    safely(() => {
      if (win.onerror === onerror) win.onerror = old;
    });
    safely(() => win.removeEventListener("unhandledrejection", rejection));
  };
}
function submitWindowFeedback(client, feedback, window) {
  return sdk.submitFeedbackWithScreenshot(client, feedback, async () =>
    (await window.webContents.capturePage()).toPNG().toString("base64"),
  );
}
module.exports = {
  ...sdk,
  installMain,
  installRenderer,
  exposeBridge,
  submitWindowFeedback,
};
