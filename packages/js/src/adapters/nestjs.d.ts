import type { BlastoClient } from '../index.js'

export class BlastoExceptionFilter {
  constructor(client: BlastoClient, delegate: {catch(error: any, host: any): any})
  catch(error: unknown, host: any): any
}
export class BlastoInterceptor {
  constructor(client: BlastoClient, tap: (observer: {error: (error: unknown) => void}) => any)
  intercept(context: any, next: any): any
}
