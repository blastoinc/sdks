# Koa

Follow [client setup](../README.md). Register Blasto before the routes that can throw and inside your application's outer error responder.

```js
import Koa from 'koa'
import { errorMiddleware } from '@blasto/sdk/koa'
import { client } from './blasto.js'

const app = new Koa()
app.use(async (ctx, next) => {
  try { await next() }
  catch { ctx.status = 500; ctx.body = 'Request failed' }
})
app.use(errorMiddleware(client))
app.use(async () => { throw new Error('Koa probe') })
app.listen(3000)
```

Send one local request. The adapter captures the exception, method and matched route where available and rethrows the original error. Confirm that the outer middleware sets the response and one report arrives. Replace the probe with the application's routes.
