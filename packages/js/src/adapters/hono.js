import { capture } from './common.js'

export function blastoMiddleware(client) {
  return async (ctx, next) => {
    try {
      const result = await next()
      if (ctx.error) capture(client, ctx.error, ctx.req)
      return result
    } catch (error) {
      capture(client, error, ctx.req)
      throw error
    } finally {
      try {
        const execution = ctx.executionCtx ?? ctx
        execution.waitUntil?.(client.flush())
      } catch { /* executionCtx is unavailable outside Workers. */ }
    }
  }
}
