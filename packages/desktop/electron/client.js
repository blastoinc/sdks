"use strict";
const mask = "[REDACTED]";
const sensitive =
  /password|passwd|secret|token|api[-_]?key|authorization|cookie|credit[-_]?card|ssn/i;
const pattern =
  /bearer\s+[a-z0-9._~+\/=-]+|(?:sk-|ghp_|akia|xai-)[a-z0-9_-]+|eyj[a-z0-9_-]*\.[a-z0-9_-]+\.[a-z0-9_-]+|[a-z0-9._%+-]{1,254}@[a-z0-9.-]+\.[a-z]{2,}|[0-9]{3}[- ][0-9]{2}[- ][0-9]{4}|(?:[0-9][ -]?){12,18}[0-9]|[0-9]{9}/gi;
const redactString = (value) => String(value).replace(pattern, mask);
function redactValue(value, depth = 0, seen = new WeakSet()) {
  if (value && typeof value === "object") {
    if (seen.has(value)) return mask;
    seen.add(value);
  }
  if (depth > 24) return mask;
  if (typeof value === "string") return redactString(value);
  if (
    typeof value === "number" &&
    Number.isInteger(value) &&
    Math.abs(value) >= 1e8
  )
    return mask;
  if (Array.isArray(value)) return value.map((v) => redactValue(v, depth + 1, seen));
  if (value && typeof value === "object") {
    const out = Object.create(null);
    for (const key of Object.keys(value)) {
      out[redactString(key)] = sensitive.test(key)
        ? mask
        : redactValue(value[key], depth + 1, seen);
    }
    return out;
  }
  if (typeof value === "bigint" || typeof value === "function")
    throw TypeError("Unsupported context");
  return value;
}
function safely(fn) {
  try {
    return fn();
  } catch {
    return undefined;
  }
}
function notify(fn) {
  try {
    Promise.resolve(fn()).catch(() => {});
  } catch {}
}
async function bounded(fn, ms, cancel) {
  let timer;
  try {
    return await Promise.race([
      Promise.resolve().then(fn),
      new Promise((resolve) => {
        timer = setTimeout(() => {
          safely(() => cancel?.());
          resolve(false);
        }, ms);
      }),
    ]);
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}
function createClient(options) {
  let token,
    base,
    send,
    timeout = 2000;
  safely(() => {
    const { intakeToken, endpoint, fetch, timeoutMs } = options;
    if (
      typeof intakeToken !== "string" ||
      !/^[a-z0-9._~+/=-]+$/i.test(intakeToken) ||
      /^(sk-|xai-|akia|ghp_)/i.test(intakeToken)
    )
      return;
    if (
      typeof endpoint !== "string" ||
      !/^https?:\/\/[^/?#@\s]+(\/[^?#\s]*)?$/i.test(endpoint)
    )
      return;
    base = endpoint.replace(/\/+$/, "");
    send = fetch ?? globalThis.fetch.bind(globalThis);
    if (Number.isFinite(timeoutMs) && timeoutMs > 0) timeout = timeoutMs;
    token = intakeToken;
  });
  let pending = 0;
  function post(path, build, screenshot) {
    if (pending >= 16) return Promise.resolve(false);
    pending++;
    return bounded(async () => {
      if (!token) return false;
      const event = redactValue(build());
      if (screenshot) {
        if (
          typeof screenshot !== "string" ||
          screenshot.length > 2800000 ||
          !/^iVBORw0KGgo[A-Za-z0-9+/]*={0,2}$/.test(screenshot)
        )
          return false;
        event.attachments = [
          {
            filename: "screenshot.png",
            contentType: "image/png",
            dataBase64: screenshot,
          },
        ];
      }
      const ctrl =
        typeof AbortController === "function"
          ? new AbortController()
          : undefined;
      const body = JSON.stringify(event);
      return bounded(
        async () => {
          const response = await send(base + "/api/intake/" + path, {
            method: "POST",
            redirect: "error",
            credentials: "omit",
            headers: {
              "Content-Type": "application/json",
              Authorization: "Bearer " + token,
            },
            body,
            signal: ctrl?.signal,
          });
          return response.ok === true;
        },
        timeout,
        () => ctrl?.abort(),
      );
    }, timeout + 50).finally(() => { pending--; });
  }
  return {
    captureError: (error, context) =>
      post("telemetry", () => ({
        message: String(error?.message ?? error),
        stack: error?.stack,
        context,
      })),
    submitBug: (title, description, context, png) =>
      post("bugs", () => ({ title, description, context }), png),
    submitFeatureRequest: (title, description, context, png) =>
      post("feature-requests", () => ({ title, description, context }), png),
  };
}
async function submitFeedbackWithScreenshot(client, feedback, capture) {
  return bounded(async () => {
    const { kind, title, description, context, includeScreenshot } = feedback;
    const png =
      includeScreenshot === true ? await bounded(capture, 2000) : undefined;
    if (kind === "bug")
      return client.submitBug(title, description, context, png);
    if (kind === "feature")
      return client.submitFeatureRequest(title, description, context, png);
    return false;
  }, 5000);
}
module.exports = {
  createClient,
  redactValue,
  redactHeaders: redactValue,
  redactString,
  submitFeedbackWithScreenshot,
  notify,
  safely,
  bounded,
};
