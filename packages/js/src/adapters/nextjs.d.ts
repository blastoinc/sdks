import type { BlastoClient } from '../index.js'

export function createOnRequestError(client: BlastoClient): (error: unknown, request: any, context: any) => Promise<void>
export function withRoute<A extends any[], R>(client: BlastoClient, handler: (...args: A) => R): (...args: A) => Promise<Awaited<R>>
export const withApiRoute: typeof withRoute
export function withPagesError<C, R>(client: BlastoClient, handler: (ctx: C) => R): (ctx: C) => R
