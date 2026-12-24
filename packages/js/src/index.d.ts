export interface QueueOptions {
  maxQueueSize?: number
  dropPolicy?: 'drop-oldest' | 'drop-newest'
  maxPerMinute?: number
  dedupWindowMs?: number
}
export interface BlastoOptions extends QueueOptions {
  coreUrl: string
  intakeKey: string
  timeoutMs?: number
  denylist?: string[]
  beaconUrl?: string
  fetch?: typeof fetch
}
export type Context = Record<string, unknown>
export interface Report {
  title: string
  description?: string
  context?: Context
}
export interface BugReport extends Report {
  exception?: { type: string, stack: string }
}
export class Redactor {
  constructor(denylist?: string[], intakeKey?: string)
  text(value: string): string
  redact(input: unknown): unknown
}
export class BackpressureQueue<T> {
  constructor(options?: QueueOptions)
  readonly size: number
  push(item: T, fingerprint: string, now?: number): boolean
  peek(): T | undefined
  shift(): T | undefined
}
export class BlastoClient {
  constructor(options: BlastoOptions)
  reportBug(report: BugReport | string, context?: Context): boolean
  submitFeatureRequest(report: Report | string, context?: Context): boolean
  captureException(error: unknown, context?: Context): boolean
  flush(): Promise<number>
  flushBeacon(): Promise<number>
}
export function createBlastoClient(options: BlastoOptions): BlastoClient
