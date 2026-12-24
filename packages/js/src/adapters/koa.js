import { capture } from './common.js'

export function errorMiddleware(client) {
  return async (ctx, next) => {
    try { return await next() }
    catch (error) {
      capture(client, error, ctx.request, { route: ctx._matchedRoute })
      throw error
    }
  }
}
