import type { BlastoClient } from '../index.js'

export function createBlastoPlugin(client: BlastoClient): {install(app: any): void}
