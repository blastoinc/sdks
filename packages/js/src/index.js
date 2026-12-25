const MASK = '[REDACTED]'
const normalize = key => key.toLowerCase().replace(/[^a-z0-9]/g, '')
const privateField = /authorization|authheader|cookie|password|passwd|passphrase|secret|token|apikey|intakekey|creditcard|cardnumber|ssn|socialsecurity|email|sessionid|privatekey|^auth$|^pwd$|^cvv$/
const assignment = /\b(?:[\w.-]{0,64}(?:authorization|auth[-_ ]?header|cookie|password|passwd|pwd|secret|token|api[-_ ]?key|intake[-_ ]?key|session[-_ ]?id)|auth)["']?\s*[:=][^\r\n]*/gi

export class Redactor {
  constructor(denylist = [], intakeKey = '') {
    this.denied = new Set(denylist.map(normalize))
    this.intakeKey = intakeKey
  }

  text(value) {
    if (value.length > 8192) return MASK
    if (this.intakeKey) value = value.replaceAll(this.intakeKey, MASK)
    return value.replace(assignment, MASK)
      .replace(/\b(?:Bearer|Basic)\s+[^\s,;]+/gi, MASK)
      .replace(/\b(?:sk[-_]|gh[pousr]_|AKIA|xox[baprs]-)[a-zA-Z0-9_-]{6,}/g, MASK)
      .replace(/(?<![^\s@:<>,"'])[^\s@:<>,"']+@[^\s@<>,"']+/g, MASK)
      .replace(/\b\d{3}[- ]?\d{2}[- ]?\d{4}\b/g, MASK)
      .replace(/\b(?:\d[ -]?){12,18}\d\b/g, MASK)
  }

  redact(input) {
    let remaining = 1000
    const visit = (value, depth) => {
      if (--remaining < 0 || depth > 10) return MASK
      if (typeof value === 'string') return this.text(value)
      if (typeof value === 'number') return /\d{9}/.test(String(value)) ? MASK : value
      if (value == null || typeof value === 'boolean') return value
      if (typeof value !== 'object') return MASK
      if (Array.isArray(value)) return value.slice(0, 100).map(v => visit(v, depth + 1))
      const result = Object.create(null)
      let count = 0
      for (const key in value) {
        if (remaining <= 0 || count++ >= 100) break
        if (!Object.hasOwn(value, key) || key.length > 256) continue
        const field = normalize(key)
        result[this.text(key)] = this.denied.has(field) || privateField.test(field)
          ? MASK : visit(value[key], depth + 1)
      }
      return result
    }
    return visit(input, 0)
  }
}

export class BackpressureQueue {
  #items = []
  #seen = new Map()
  #start = -Infinity
  #count = 0

  constructor({ maxQueueSize = 100, dropPolicy = 'drop-oldest', maxPerMinute = 60,
    dedupWindowMs = 5000 } = {}) {
    if (![maxQueueSize, maxPerMinute].every(n => Number.isSafeInteger(n) && n > 0)
        || !Number.isFinite(dedupWindowMs) || dedupWindowMs < 0
        || !['drop-oldest', 'drop-newest'].includes(dropPolicy)) {
      throw new RangeError('Invalid queue limits or drop policy')
    }
    Object.assign(this, { maxQueueSize, dropPolicy, maxPerMinute, dedupWindowMs })
  }

  get size() { return this.#items.length }
  peek() { return this.#items[0] }
  shift() { return this.#items.shift() }

  push(item, fingerprint, now = performance.now()) {
    if (now - this.#start >= 60000) {
      this.#start = now
      this.#count = 0
    }
    if (this.#count >= this.maxPerMinute || now - this.#seen.get(fingerprint) < this.dedupWindowMs) return false
    if (this.size >= this.maxQueueSize) {
      if (this.dropPolicy === 'drop-newest') return false
      this.shift()
    }
    this.#count++
    this.#seen.delete(fingerprint)
    this.#seen.set(fingerprint, now)
    if (this.#seen.size > this.maxPerMinute * 2) this.#seen.delete(this.#seen.keys().next().value)
    this.#items.push(item)
    return true
  }
}

export class BlastoClient {
  #queue
  #redactor
  #key
  #base
  #timeout
  #fetch
  #running
  #beaconBase

  constructor(options) {
    const { coreUrl, intakeKey, timeoutMs = 1500, denylist, fetch: send = globalThis.fetch, beaconUrl } = options
    const url = new URL(coreUrl)
    if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password || url.search || url.hash
        || typeof intakeKey !== 'string' || !intakeKey || /\s/.test(intakeKey)
        || !Number.isFinite(timeoutMs) || timeoutMs <= 0) {
      throw new TypeError('Invalid gateway configuration')
    }
    this.#base = url.href.replace(/\/+$/, '')
    this.#key = intakeKey
    this.#redactor = new Redactor(denylist, intakeKey)
    this.#timeout = timeoutMs
    this.#fetch = (url, init) => send(url, init)
    this.#queue = new BackpressureQueue(options)
    if (beaconUrl) {
      const relay = new URL(beaconUrl, location.origin)
      if (relay.origin !== location.origin || relay.search || relay.hash || relay.username || relay.password) {
        throw new TypeError('Beacon relay must be same-origin')
      }
      this.#beaconBase = relay.href.replace(/\/+$/, '')
    }
  }

  reportBug(report, context) { return this.#enqueue('/api/intake/bugs', report, context) }
  submitFeatureRequest(report, context) { return this.#enqueue('/api/intake/feature-requests', report, context) }

  captureException(error, context = {}) {
    try {
      return this.reportBug({
        title: String(error?.message || error || 'Unknown exception'),
        exception: { type: String(error?.name || 'Error'), stack: String(error?.stack || '') },
        context
      })
    } catch { return false }
  }

  #enqueue(path, report, context) {
    try {
      const input = typeof report === 'string' ? { title: report, context } : report
      if (typeof input?.title !== 'string' || !input.title.trim()) return false
      const { title, description, exception } = input
      const payload = { title, description }
      if (description !== undefined && typeof description !== 'string') return false
      if (exception !== undefined) {
        if (path !== '/api/intake/bugs' || typeof exception.type !== 'string' || typeof exception.stack !== 'string') return false
        payload.exception = { type: exception.type, stack: exception.stack }
      }
      payload.context = input.context ?? context ?? undefined
      if (payload.context !== undefined && (typeof payload.context !== 'object' || Array.isArray(payload.context))) return false
      const data = this.#redactor.redact(payload)
      if (typeof data.title !== 'string') return false
      if (data.context === MASK) delete data.context
      if (data.exception === MASK) delete data.exception
      const body = JSON.stringify(data)
      if (new TextEncoder().encode(body).length > 60000) return false
      if (!this.#queue.push({ path, body }, path + ':' + data.title)) return false
      this.flush()
      return true
    } catch { return false }
  }

  async #send({ path, body }) {
    const controller = new AbortController()
    let timer
    try {
      const timeout = new Promise(resolve => {
        timer = setTimeout(() => { controller.abort(); resolve(false) }, this.#timeout)
      })
      const response = await Promise.race([timeout, this.#fetch(this.#base + path, {
        method: 'POST', headers: { Authorization: 'Bearer ' + this.#key, 'Content-Type': 'application/json' },
        body, signal: controller.signal, redirect: 'error', credentials: 'omit',
        keepalive: typeof window !== 'undefined'
      })])
      response?.body?.cancel?.().catch(() => {})
      return !!response?.ok
    } finally { clearTimeout(timer) }
  }

  flush() {
    if (!this.#running) {
      this.#running = Promise.resolve().then(async () => {
        let delivered = 0
        while (this.#queue.size) {
          try {
            if (await this.#send(this.#queue.shift())) delivered++
          } catch { /* Delivery is best effort. */ }
        }
        this.#running = undefined
        return delivered
      })
    }
    return this.#running
  }

  // Beacon has no custom headers. The same-origin relay adds the intake key.
  flushBeacon() {
    if (!this.#beaconBase || !globalThis.navigator?.sendBeacon) return this.flush()
    while (this.#queue.size) {
      const event = this.#queue.peek()
      try {
        const blob = new Blob([event.body], { type: 'application/json' })
        if (!navigator.sendBeacon(this.#beaconBase + event.path, blob)) break
        this.#queue.shift()
      } catch { break }
    }
    return this.flush()
  }
}

export const createBlastoClient = options => new BlastoClient(options)
