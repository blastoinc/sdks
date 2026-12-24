# React

Create [the browser client](browser.md) in the client-side entry point. Pass your existing React runtime to the boundary factory once, outside render.

```jsx
import React from 'react'
import { createRoot } from 'react-dom/client'
import { createErrorBoundary } from '@blasto/sdk/react'
import { client } from './browser-client.js'
import App from './App.jsx'

const Boundary = createErrorBoundary(React, client)
createRoot(document.getElementById('root')).render(
  <Boundary fallback={<p>Unable to display this screen.</p>}>
    <App />
  </Boundary>
)
```

The boundary captures render failures with a sanitized component stack. Global listeners handle uncaught async errors. For errors already caught in event handlers, call `client.captureException(error)` explicitly.

Test with a child component that throws during render. Check the fallback and report, then restore the child. Development builds may emit duplicate errors, so keep the deduplication window enabled.
