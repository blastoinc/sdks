# Hono on Workers and edge runtimes

Install [the package](../README.md) and configure `BLASTO_CORE_URL` as the tenant's HTTPS base URL. Bind `BLASTO_INTAKE_KEY` as a Worker secret. Never include a model key. Register the middleware before your routes.

```js
import { Hono } from 'hono'
import { createBlastoClient } from '@blasto/sdk'
import { blastoMiddleware } from '@blasto/sdk/hono'

const app = new Hono()
app.use('*', (ctx, next) => {
  const client = createBlastoClient({
    coreUrl: ctx.env.BLASTO_CORE_URL,
    intakeKey: ctx.env.BLASTO_INTAKE_KEY,
    denylist: ['customer_id']
  })
  return blastoMiddleware(client)(ctx, next)
})
app.get('/probe', () => { throw new Error('Hono probe') })
export default app
```

The adapter checks both thrown errors and `ctx.error`. It uses `ctx.executionCtx.waitUntil(client.flush())` where available and supports a direct `ctx.waitUntil`. This lets the response finish while the runtime drains reports. The example scopes network work and queue limits to one Worker request. Apply a separate aggregate rate limit for high-volume deployments. For a persistent Node process, register `app.use('*', blastoMiddleware(client))` with a shared client.

Trigger the test route locally and verify the normal error response and a sanitized bug. Remove the route before deploying.
