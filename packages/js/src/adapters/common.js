export function requestContext(request) {
  const method = request?.method
  const route = request?.routeOptions?.url ?? request?.route?.path ?? request?.routePath
  return { method, route }
}
export function capture(client, error, request, extra) {
  try {
    client.captureException(error, { ...requestContext(request), ...extra })
  } catch { /* Keep host errors intact. */ }
}
