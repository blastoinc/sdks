import { capture, requestContext } from './common.js'

export function requestMiddleware(client) {
  return (req, res, next) => {
    res.locals.blasto = { client, context: requestContext(req) }
    next()
  }
}

export function errorMiddleware(client) {
  return (error, req, res, next) => {
    capture(client, error, req, res.locals?.blasto?.context?.route ? res.locals.blasto.context : {})
    next(error)
  }
}
