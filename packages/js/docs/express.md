# Express

Create [the server client](../README.md) and install both handlers around your routes. The context middleware populates `res.locals.blasto`. The four-argument error middleware captures the error and passes it to the next error handler.

```js
import express from 'express'
import { requestMiddleware, errorMiddleware } from '@blasto/sdk/express'
import { client } from './blasto.js'

const app = express()
app.use(requestMiddleware(client))
app.get('/probe', (req, res, next) => next(new Error('Express probe')))
app.use(errorMiddleware(client))
app.use((err, req, res, next) => res.status(500).send('Request failed'))
app.listen(3000)
```

Request `/probe` locally. Check for the 500 response and one sanitized bug. Place the Blasto error handler before any handler that terminates the response. For manually handled issues, use `res.locals.blasto.client.reportBug('Cart failed')`. Remove the test route before deployment.
