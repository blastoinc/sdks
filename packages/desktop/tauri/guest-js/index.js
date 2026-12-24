const mask = "[REDACTED]";
const pattern =
  /bearer\s+[a-z0-9._~+\/=-]+|(?:sk-|ghp_|akia|xai-)[a-z0-9_-]+|eyj[a-z0-9_-]*\.[a-z0-9_-]+\.[a-z0-9_-]+|[a-z0-9._%+-]{1,254}@[a-z0-9.-]+\.[a-z]{2,}|[0-9]{3}[- ][0-9]{2}[- ][0-9]{4}|(?:[0-9][ -]?){12,18}[0-9]|[0-9]{9}/gi;
const redactString = (value) => String(value).replace(pattern, mask);

export function createBlasto(invoke, timeoutMs = 2500) {
  async function submit(kind, title, description = "") {
    let timer;
    try {
      return (
        (await Promise.race([
          invoke("plugin:blasto|submit", {
            kind,
            title: redactString(title),
            description: redactString(description),
          }),
          new Promise((resolve) => {
            timer = setTimeout(() => resolve(false), timeoutMs);
          }),
        ])) === true
      );
    } catch {
      return false;
    } finally {
      clearTimeout(timer);
    }
  }
  return {
    captureError(error) {
      try {
        return submit("error", String(error?.message ?? error));
      } catch {
        return Promise.resolve(false);
      }
    },
    submitBug: (title, text) => submit("bug", title, text),
    submitFeatureRequest: (title, text) => submit("feature", title, text),
  };
}
