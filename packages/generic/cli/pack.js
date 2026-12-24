import { copyFileSync, mkdirSync } from 'node:fs'

// Ship exactly the same zero-dependency implementation as @blasto/sdk.
mkdirSync('dist', { recursive: true })
copyFileSync('../../js/src/index.js', 'dist/index.js')
