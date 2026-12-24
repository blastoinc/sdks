import type { BlastoClient } from '../index.js'

export function installBrowser(client: BlastoClient, target?: Window): () => void
export function captureScreenshot<T extends Element>(root: T, options?: {
  enabled?: boolean
  render?: (root: T) => HTMLCanvasElement | Promise<HTMLCanvasElement>
  maskSelectors?: string[]
}): Promise<string | null>
