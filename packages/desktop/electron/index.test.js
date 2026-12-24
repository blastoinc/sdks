const test = require("node:test"),
  assert = require("node:assert/strict"),
  sdk = require(".");
const calls = [];
const config = {
  endpoint: "https://tenant/",
  intakeToken: "intake",
  fetch: async (url, init) => {
    calls.push({ url, ...init });
    return { ok: true };
  },
};
const client = sdk.createClient(config);
const tick = () => new Promise((resolve) => setImmediate(resolve));
test("redacts text and nested headers without mutation", () => {
  for (const s of [
    "a+b@test.org",
    "111-22-3333",
    "4111 1111 1111 1111",
    "Bearer example",
    "eyJabc.def.ghi",
    "ghp_test",
    "AKIAEXAMPLE",
    "sk-example",
  ])
    assert.equal(sdk.redactString(s), "[REDACTED]", s);
  for (const k of "password|passwd|secret|token|api_key|apikey|authorization|cookie|set-cookie|credit_card|ssn".split(
    "|",
  )) {
    const obj = { [k]: "raw" };
    assert.equal(sdk.redactHeaders([obj])[0][k], "[REDACTED]");
    assert.equal(obj[k], "raw");
  }
});
test("posts three sanitized payloads and only attaches opted-in PNG", async () => {
  calls.length = 0;
  const image = "iVBORw0KGgoAAA==";
  assert.equal(
    await client.captureError(Error("a@b.co"), { password: "leak" }),
    true,
  );
  let count = 0;
  for (const kind of ["bug", "feature"])
    assert.equal(
      await sdk.submitFeedbackWithScreenshot(
        client,
        {
          kind,
          title: "a@b.co",
          description: "Bearer leak",
          includeScreenshot: kind === "feature",
        },
        async () => {
          count++;
          return image;
        },
      ),
      true,
    );
  assert.equal(count, 1);
  assert.deepEqual(
    calls.map((c) => c.url),
    ["telemetry", "bugs", "feature-requests"].map(
      (path) => "https://tenant/api/intake/" + path,
    ),
  );
  for (const c of calls) {
    assert.equal(c.headers.Authorization, "Bearer intake");
    assert.equal(c.method, "POST");
    assert.doesNotMatch(c.body, /a@b\.co|leak/);
    assert.match(c.body, /REDACTED/);
  }
  assert.equal(JSON.parse(calls[1].body).attachments, undefined);
  assert.equal(JSON.parse(calls[2].body).attachments[0].dataBase64, image);
});
test("serialization, network, hooks, timeout and HTTP failures are contained", async () => {
  for (const fetch of [
    () => {
      throw Error();
    },
    async () => {
      throw Error();
    },
    () => new Promise(() => {}),
    async () => ({ ok: false, status: 403 }),
    async () => ({ ok: false, status: 503 }),
  ]) {
    assert.equal(
      await sdk
        .createClient({ ...config, fetch, timeoutMs: 10 })
        .captureError("err"),
      false,
    );
  }
  assert.equal(
    await client.captureError("error", {
      get bad() {
        throw Error();
      },
    }),
    false,
  );
  assert.equal(await client.submitBug("bad", "input", 1n), false);
  assert.equal(
    await sdk
      .createClient({ ...config, intakeToken: "sk-invalid" })
      .captureError("err"),
    false,
  );
  assert.equal(
    await sdk.submitFeedbackWithScreenshot(
      client,
      { kind: "bug", title: "ok", description: "ok", includeScreenshot: true },
      () => {
        throw Error();
      },
    ),
    true,
  );
});
test("main, isolated IPC, renderer and cleanup", async () => {
  calls.length = 0;
  const { EventEmitter } = require("node:events");
  const runtime = new EventEmitter(),
    app = new EventEmitter(),
    ipcMain = new EventEmitter();
  const stop = sdk.installMain(client, {
    process: runtime,
    app,
    ipcMain,
    allowSender: (e) => e.id === 1,
  });
  runtime.emit("uncaughtException", Error("fault"));
  runtime.emit("unhandledRejection", "promise");
  app.emit("render-process-gone", {}, null, { reason: "exit" });
  const win = {
    addEventListener(k, f) {
      this[k] = f;
    },
    removeEventListener(k) {
      delete this[k];
    },
  };
  sdk.exposeBridge(
    {
      exposeInMainWorld(k, v) {
        win[k] = v;
      },
    },
    { send: (k, v) => ipcMain.emit(k, { id: 1 }, v) },
  );
  const restore = sdk.installRenderer(win);
  win.onerror("exception");
  win.unhandledrejection({ reason: "rejected" });
  ipcMain.emit("blasto:renderer-error", { id: 2 }, "unsafe");
  await tick();
  assert.equal(calls.length, 5);
  restore();
  stop();
  assert.equal(win.onerror, undefined);
  assert.equal(runtime.listenerCount("uncaughtException"), 0);
  assert.ok(
    await sdk.submitWindowFeedback(
      client,
      {
        kind: "feature",
        title: "ok",
        description: "x",
        includeScreenshot: true,
      },
      {
        webContents: {
          capturePage: async () => ({
            toPNG: () => Buffer.from("iVBORw0KGgoAAA==", "base64"),
          }),
        },
      },
    ),
  );
  assert.ok(JSON.parse(calls.at(-1).body).attachments);
});

test("cycles and invalid credentials cannot leak into reports", async () => {
  const context = { password: "leak" };
  context.self = context;
  assert.equal(sdk.redactValue(context).self, "[REDACTED]");
  assert.equal(sdk.redactString("xai-example"), "[REDACTED]");
  for (const intakeToken of ["xai-invalid", "bad\nheader", ""]) {
    const client = sdk.createClient({ ...config, intakeToken });
    assert.equal(await client.captureError("ignored"), false);
  }
});
test("the main process preserves Node's fatal error policy", () => {
  const before = process.listenerCount("uncaughtException");
  const monitors = process.listenerCount("uncaughtExceptionMonitor");
  const stop = sdk.installMain(client);
  try {
    assert.equal(process.listenerCount("uncaughtException"), before);
    assert.equal(process.listenerCount("uncaughtExceptionMonitor"), monitors + 1);
  } finally {
    stop();
  }
  assert.equal(process.listenerCount("uncaughtExceptionMonitor"), monitors);
});
