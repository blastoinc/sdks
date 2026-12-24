import type { BlastoClient } from '../index.js'

export function blastoMiddleware(client: BlastoClient): (ctx: any, next: () => Promise<void>) => Promise<void>
