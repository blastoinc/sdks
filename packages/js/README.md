# @blasto/sdk

Use the same zero-dependency ESM client in Node 20+, Workers and modern browsers. TypeScript declarations are included for every entry point. Import only the integrations you use.

## Quick start

1. Run `npm install @blasto/sdk` or `npm install /absolute/path/to/packages/js` for a local checkout.
2. Supply your tenant's HTTPS Blasto Core Intake Gateway URL and intake key through the runtime environment. Keep server credentials out of browser bundles. Apps and Workers never need AI model keys.
3. Create `blasto.js` in an ESM project and export one client.

```js
import { createBlastoClient } from '@blasto/sdk'

export const client = createBlastoClient({
  coreUrl: process.env.BLASTO_CORE_URL,
  intakeKey: process.env.BLASTO_INTAKE_KEY,
  denylist: ['customer_id', 'internal_note']
})
```

In a script, import `client`, call `client.reportBug('Checkout failed', { step: 'payment' })` and finish with `await client.flush()`. Servers can leave delivery to the automatic drain.

## Setup by runtime

- **Core** · [Plain JavaScript and TypeScript](docs/plain-js-ts.md)
- **HTTP servers** · [Express](docs/express.md) · [Fastify](docs/fastify.md) · [NestJS](docs/nestjs.md) · [Koa](docs/koa.md)
- **Edge and full stack** · [Hono and Workers](docs/hono.md) · [Next.js App and Pages Routers](docs/nextjs.md)
- **Frontend** · [Browser errors, beacon and screenshots](docs/browser.md) · [React](docs/react.md) · [Vue](docs/vue.md)

## Defaults and failure handling

| Option | Default | Meaning |
| --- | --- | --- |
| `maxQueueSize` | 100 | Pending reports per client |
| `dropPolicy` | `drop-oldest` | Use `drop-newest` to keep existing work |
| `maxPerMinute` | 60 | Fixed admission budget |
| `dedupWindowMs` | 5000 | Suppress matching paths and sanitized titles. Zero disables this check |
| `timeoutMs` | 1500 | Per-request abort timeout |
| `denylist` | `[]` | Extra private field names at any depth |

Reports use an intake bearer header, JSON and fetch with redirects disabled. Enqueue returns a boolean. A scheduled drain delivers serially, drops failed events and continues. `flush()` shares the in-flight promise and returns the successful send count for that drain. Avoid awaiting it on a request path.

The redactor masks emails, auth headers, tokens, keys, cookies, passwords, SSNs, card numbers and denied fields. Supply small structured context, exclude raw requests and never include unreviewed screenshots. Oversized snapshots above 60,000 bytes are dropped. Run `npm test` in this directory offline with Node's native test runner.
