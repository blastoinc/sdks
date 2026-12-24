import type { BlastoClient } from '../index.js'

export function requestMiddleware(client: BlastoClient): (req: any, res: any, next: () => void) => void
export function errorMiddleware(client: BlastoClient): (error: unknown, req: any, res: any, next: (error: any) => void) => void
