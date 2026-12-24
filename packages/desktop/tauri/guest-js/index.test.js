import test from "node:test";
import assert from "node:assert/strict";
import { createBlasto } from "./index.js";
test("invokes only the submission command", async () => {
  const calls = [];
  const c = createBlasto((command, payload) => {
    calls.push([command, payload.kind]);
    return true;
  });
  await c.captureError(Error("x"));
  await c.submitBug("title", "text");
  await c.submitFeatureRequest("title", "text");
  assert.deepEqual(
    calls,
    ["error", "bug", "feature"].map((k) => ["plugin:blasto|submit", k]),
  );
  assert.equal(
    await createBlasto(() => {
      throw Error();
    }).captureError("offline"),
    false,
  );
});
test("scrubs messages before IPC and limits stalled invokes", async () => {
  let sent;
  const client = createBlasto((_, args) => {
    sent = args;
    return new Promise(() => {});
  }, 10);
  assert.equal(await client.submitBug("user@example.org", "Bearer sample"), false);
  assert.deepEqual(sent, {kind:"bug",title:"[REDACTED]",description:"[REDACTED]"});
});
