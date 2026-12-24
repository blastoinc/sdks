# Next.js

Create the [server client](../README.md) in a server-only module. Keep the intake key out of `NEXT_PUBLIC_*` variables. Choose one reporting hook per error path.

## App Router

For applications supporting the instrumentation hook, create `instrumentation.js` at the project root or under `src` alongside `app`.

```js
import { createOnRequestError } from '@blasto/sdk/nextjs'
import { client } from './blasto.js'

export const onRequestError = createOnRequestError(client)
```

For a selected route handler, wrap its function directly. Adjust the relative import for your project layout.

```js
import { withRoute } from '@blasto/sdk/nextjs'
import { client } from '../../../blasto.js'

export const GET = withRoute(client, async (request, context) => {
  throw new Error('App route probe')
})
```

## Pages Router

In `pages/api/probe.js` wrap the API handler. The wrapper preserves its arguments and rethrows failures.

```js
import { withApiRoute } from '@blasto/sdk/nextjs'
import { client } from '../../blasto.js'

export default withApiRoute(client, async (req, res) => {
  throw new Error('Pages API probe')
})
```

For a custom `pages/_error.js`, keep the client import inside the server branch so the browser never receives the server key.

```js
import NextError from 'next/error'
import { withPagesError } from '@blasto/sdk/nextjs'

export default function ErrorPage(props) { return <NextError {...props} /> }
ErrorPage.getInitialProps = async ctx => {
  if (typeof window !== 'undefined') return NextError.getInitialProps(ctx)
  const { client } = await import('../blasto.js')
  return withPagesError(client, NextError.getInitialProps)(ctx)
}
```

Verify each selected hook against a development route. Expect the usual framework error response. If a runtime stops background work immediately after responding, use its lifecycle hook to retain the flush promise. Remove the synthetic failures when done.
