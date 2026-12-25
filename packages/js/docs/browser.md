# Browser errors and screenshots

Install [the SDK](../README.md) in your ESM project. A browser key is visible to visitors. Use only an intake key intended for public clients, restrict accepted origins and requests on your deployment, and never embed a privileged server key. If only server credentials are available, report from your backend. Allow the app origin, POST, Authorization and Content-Type for cross-origin intake.

## Global errors

Create `browser-client.js` after your runtime configuration loads.

```js
import { createBlastoClient } from '@blasto/sdk'
import { installBrowser } from '@blasto/sdk/browser'

export const client = createBlastoClient({
  coreUrl: window.appConfig.coreUrl,
  intakeKey: window.appConfig.publicIntakeKey,
  denylist: ['account_number']
})
export const uninstall = installBrowser(client)
```

The adapter listens for the same error events as `window.onerror`, plus `unhandledrejection` and `pagehide`. It leaves other handlers in place. Call `uninstall()` before remounting. In a development build, run `Promise.reject(new Error('Browser probe'))` and inspect the sanitized JSON request in the network panel.

## Page exit

Fetch uses `keepalive` and a bearer header. Browsers cannot attach a custom authorization header with `sendBeacon`. To enable beacons for pending events, configure `beaconUrl: '/reports'` only when your app serves a trusted same-origin relay. It must accept JSON at `/reports/api/intake/bugs` and `/reports/api/intake/feature-requests`, validate origin and payload, rate limit requests and attach the tenant intake key when forwarding to the gateway. Never put the key in the URL or body. A rejected beacon falls back to authenticated fetch.

## Opt-in screenshot

For a canvas use `captureScreenshot(canvas, { enabled: true })`. For DOM content, supply an existing **local** renderer that returns a canvas of the root's visible bounds without scrolling, cropping or uploading anything.

```js
import { captureScreenshot } from '@blasto/sdk/browser'

const preview = await captureScreenshot(document.querySelector('#checkout'), {
  enabled: userConsented,
  render: renderToLocalCanvas,
  maskSelectors: ['.customer-name', '[data-order-number]']
})
```

The helper returns a local PNG data URL or `null`. It masks input fields, editable elements, `[data-private]`, `[data-blasto-mask]` and your selectors on a separate canvas. It cannot identify text drawn into pixels or content inside frames. Mask sensitive pixels at the source, keep the layout still and review the preview before any manual attachment upload. No screenshot is captured or sent automatically.
