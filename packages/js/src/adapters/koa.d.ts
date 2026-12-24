import type { BlastoClient } from '../index.js'

export function errorMiddleware(client: BlastoClient): (ctx: any, next: () => Promise<any>) => Promise<any>
