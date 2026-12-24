# Vue 3

Create [the browser client](browser.md). Install the plugin after any custom Vue error handler and before mounting the app.

```js
import { createApp } from 'vue'
import { createBlastoPlugin } from '@blasto/sdk/vue'
import { client } from './browser-client.js'
import App from './App.vue'

const app = createApp(App)
app.use(createBlastoPlugin(client))
app.mount('#app')
```

The plugin wraps `app.config.errorHandler` and forwards the original error, component and info to the previous handler. Only the exception and diagnostic info go to the client. Without a prior handler the error is also logged locally.

Throw a synthetic error from a test component's mounted hook. Check that the prior handler still runs and that a sanitized report appears. Use the browser adapter for uncaught promises outside Vue.
