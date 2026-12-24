# Fastify

After [client setup](../README.md), register the plugin before the routes you want to observe. The async `onError` hook records the request method and route template. Fastify retains control of the response.

```js
import Fastify from 'fastify'
import blastoPlugin from '@blasto/sdk/fastify'
import { client } from './blasto.js'

const app = Fastify()
await app.register(blastoPlugin, { client })
app.get('/probe', async () => { throw new Error('Fastify probe') })
const response = await app.inject({ method: 'GET', url: '/probe' })
console.log(response.statusCode)
await client.flush()
await app.close()
```

Use the injection above in a development test. Verify status 500 and one bug. In a running server, register once at the intended scope and reserve explicit flush for teardown.
