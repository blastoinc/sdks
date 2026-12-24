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
test("Expo chains ErrorUtils and rejection handlers, then restores hooks", async () => {
  calls.length = 0;
  let forwarded = 0,
    active = false;
  const old = () => {
    forwarded++;
    throw Error();
  };
  let handler = old;
  const host = {
    ErrorUtils: {
      getGlobalHandler: () => handler,
      setGlobalHandler: (v) => (handler = v),
    },
  };
  const bridge = new sdk.NativeCrashBridge({
    install() {
      active = true;
      return true;
    },
    uninstall() {
      active = false;
      return true;
    },
  });
  const { uninstall } = sdk.installExpo(config, host, bridge);
  handler(Error("fault"), true);
  host.onunhandledrejection({ reason: "promise" });
  await tick();
  assert.equal(calls.length, 2);
  assert.equal(forwarded, 1);
  assert.ok(active);
  uninstall();
  await tick();
  assert.equal(handler, old);
  assert.equal(active, false);
  assert.equal(await new sdk.NativeCrashBridge({}).install(), false);
  sdk.installGlobalHandlers(
    {
      captureError() {
        throw Error();
      },
    },
    { ErrorUtils: null },
  )();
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
