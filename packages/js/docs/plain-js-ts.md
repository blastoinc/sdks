# JavaScript and TypeScript

Complete [installation](../README.md). Use the shared `blasto.js` module from the quick start or create a typed module in a TypeScript project with ESM resolution.

```ts
import { BlastoClient, type BlastoOptions } from '@blasto/sdk'

export function makeClient(coreUrl: string, intakeKey: string) {
  const options: BlastoOptions = {
    coreUrl, intakeKey, timeoutMs: 1000, maxQueueSize: 25,
    dropPolicy: 'drop-newest', maxPerMinute: 30, dedupWindowMs: 3000,
    denylist: ['customer_id']
  }
  return new BlastoClient(options)
}
```

In a Node test script, import the shared client and submit synthetic reports.

```js
import { client } from './blasto.js'

client.reportBug({ title: 'Cart failed', description: 'After reload', context: { step: 2 } })
client.submitFeatureRequest({ title: 'Save carts', description: 'Resume later' })
try {
  throw new Error('Synthetic failure')
} catch (error) {
  client.captureException(error, { customer_id: 'fixture' })
}
console.log(await client.flush())
```

A successful test drain returns 3. If a call returns false, inspect limits, duplicate titles and input shape. To check masking offline, use `new Redactor(['customer_id']).redact(sample)` after importing `Redactor` from `@blasto/sdk`. Pass a mock `fetch` function in your own unit tests. For server processes reuse the client and only await flush at controlled shutdown.
