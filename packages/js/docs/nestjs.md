# NestJS

Create the [shared client](../README.md) and choose a single integration for HTTP failures. In `main.ts`, after creating `app` and before `app.listen`, register a filter that delegates to Nest's existing response logic.

```ts
import { BaseExceptionFilter, HttpAdapterHost } from '@nestjs/core'
import { BlastoExceptionFilter } from '@blasto/sdk/nestjs'
import { client } from './blasto.js'

const { httpAdapter } = app.get(HttpAdapterHost)
app.useGlobalFilters(new BlastoExceptionFilter(client, new BaseExceptionFilter(httpAdapter)))
```

If your application already has a custom filter, pass its instance as the delegate. To observe controller observables instead, supply your application's RxJS `tap` operator to the interceptor.

```ts
import { tap } from 'rxjs'
import { BlastoInterceptor } from '@blasto/sdk/nestjs'
import { client } from './blasto.js'

app.useGlobalInterceptors(new BlastoInterceptor(client, tap))
```

The interceptor observes the error channel and preserves the original stream. Throw a synthetic exception in a test controller. Check that the configured Nest error response remains intact and that one report arrives.
