export function createBlastoPlugin(client) {
  return {
    install(app) {
      const previous = app.config.errorHandler
      app.config.errorHandler = (error, instance, info) => {
        client.captureException(error, { info })
        if (previous) return previous(error, instance, info)
        console.error(error)
      }
    }
  }
}
