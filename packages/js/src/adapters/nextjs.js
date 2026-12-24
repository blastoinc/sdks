import { capture } from './common.js'

export function createOnRequestError(client) {
  return async function onRequestError(error, request, context) {
    capture(client, error, request, { route: context?.routePath, router: context?.routerKind })
  }
}

export function withRoute(client, handler) {
  return async function (request, ...args) {
    try {
      return await handler.call(this, request, ...args)
    } catch (error) {
      capture(client, error, request)
      throw error
    }
  }
}

export const withApiRoute = withRoute

export function withPagesError(client, getInitialProps) {
  return function (context) {
    if (context.err) capture(client, context.err, context.req)
    return getInitialProps.call(this, context)
  }
}
