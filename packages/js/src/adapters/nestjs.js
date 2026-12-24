import { capture } from './common.js'

export class BlastoExceptionFilter {
  constructor(client, delegate) {
    this.client = client
    this.delegate = delegate
  }

  catch(error, host) {
    capture(this.client, error, host.switchToHttp().getRequest())
    return this.delegate.catch(error, host)
  }
}

export class BlastoInterceptor {
  constructor(client, tap) {
    this.client = client
    this.tap = tap
  }

  intercept(context, next) {
    const report = error => capture(this.client, error, context.switchToHttp().getRequest())
    try {
      return next.handle().pipe(this.tap({ error: report }))
    } catch (error) {
      report(error)
      throw error
    }
  }
}
