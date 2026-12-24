"use strict";
const { notify, safely, bounded, ...sdk } = require("./client");
class NativeCrashBridge {
  constructor(nativeModule) {
    this.module = nativeModule;
  }
  install() {
    return bounded(async () => !!(await this.module.install()), 2000);
  }
  uninstall() {
    return bounded(async () => !!(await this.module.uninstall()), 2000);
  }
}
function installGlobalHandlers(client, host = globalThis, bridge) {
  const cleanup = [];
  safely(() => {
    const utils = host.ErrorUtils;
    const previous = utils.getGlobalHandler();
    function handler(error, fatal) {
      notify(() => client.captureError(error, { fatal: !!fatal }));
      notify(() => previous?.(error, fatal));
    }
    utils.setGlobalHandler(handler);
    cleanup.push(() => {
      if (utils.getGlobalHandler() === handler)
        utils.setGlobalHandler(previous);
    });
  });
  safely(() => {
    const onRejection = (e) =>
      notify(() => client.captureError(e?.reason ?? e, { unhandled: true }));
    if (typeof host.addEventListener === "function") {
      host.addEventListener("unhandledrejection", onRejection);
      cleanup.push(() =>
        host.removeEventListener("unhandledrejection", onRejection),
      );
    } else {
      const old = host.onunhandledrejection;
      function handler(e) {
        onRejection(e);
        notify(() => old?.call(host, e));
      }
      host.onunhandledrejection = handler;
      cleanup.push(() => {
        if (host.onunhandledrejection === handler)
          host.onunhandledrejection = old;
      });
    }
  });
  if (bridge) {
    notify(() => bridge.install());
    cleanup.push(() => bridge.uninstall());
  }
  return () => {
    for (const fn of cleanup.splice(0)) notify(fn);
  };
}
function installExpo(options, host = globalThis, bridge) {
  const client = sdk.createClient(options);
  return { client, uninstall: installGlobalHandlers(client, host, bridge) };
}
module.exports = {
  ...sdk,
  installGlobalHandlers,
  installExpo,
  NativeCrashBridge,
};
