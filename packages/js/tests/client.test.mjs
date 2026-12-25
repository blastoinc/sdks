import assert from 'node:assert/strict'
import test from 'node:test'
import { BackpressureQueue, BlastoClient, createBlastoClient, Redactor } from '@blasto/sdk'

const config = { coreUrl: 'https://tenant.test/base/', intakeKey: 'tenant-intake-secret' }

test('nested redaction includes denied fields, keys, free text, card numbers and credentials', () => {
  const redactor = new Redactor(['customer_id'], config.intakeKey)
  const input = {
    'a@example.test': 'a@example.test',
    headers: { Authorization: 'Basic abc', Cookie: 'sid=raw', 'X-API-KEY': 'private' },
    list: [{ customerId: 'customer', card: 4111111111111111, password: 'hidden', valid: true }],
    text: 'test 123-45-6789 4111 1111 1111 1111\nBearer tok-en\nsk-live123456\ncookie: a=1; b=2\napi_key=raw\n' + config.intakeKey
  }
  const clean = redactor.redact(input)
  assert.equal(clean.list[0].valid, true)
  assert.equal(input.list[0].password, 'hidden')
  assert.doesNotMatch(JSON.stringify(clean), /example|abc|sid|raw|private|"customer"|4111|hidden|6789|tok-en|live123|a=1|b=2|tenant-intake/)
  assert.equal(redactor.text('password="two words"'), '[REDACTED]')
  assert.equal(redactor.text('x'.repeat(8193)), '[REDACTED]')
})

test('capture schedules one FIFO drain, snapshots data and never leaks the key into payloads', async () => {
  const calls = []
  const client = createBlastoClient({ ...config, denylist: ['id'], fetch: async (url, options) => {
    calls.push({ url, ...options })
    return new Response(null, { status: 202 })
  } })
  const report = { title: 'A', context: { id: 'private', step: 1 } }
  assert.equal(client.reportBug(report), true)
  report.context.step++
  assert.equal(client.reportBug('A'), false)
  assert.equal(client.submitFeatureRequest('A'), true)
  assert.equal(client.captureException(new Error('Fail a@b.com'), { note: config.intakeKey }), true)
  assert.equal(calls.length, 0)
  const pending = client.flush()
  assert.equal(client.flush(), pending)
  assert.equal(await pending, 3)
  assert.deepEqual(calls.map(x => x.url), ['bugs', 'feature-requests', 'bugs'].map(p => config.coreUrl + 'api/intake/' + p))
  for (const call of calls) {
    assert.equal(call.method, 'POST')
    assert.equal(call.headers.Authorization, 'Bearer ' + config.intakeKey)
    assert.equal(call.redirect, 'error')
    assert.doesNotMatch(call.body, /private|a@b.com|tenant-intake/)
  }
  assert.equal(JSON.parse(calls[0].body).context.step, 1)
  assert.equal(JSON.parse(calls[2].body).exception.type, 'Error')
  assert.equal(await client.flush(), 0)
})

test('invalid config, empty and oversized reports, cycles and throwing accessors', async () => {
  for (const invalid of [{ coreUrl: 'file:///a' }, { intakeKey: '' }, { timeoutMs: 0 }, { maxQueueSize: -1 }, { dropPolicy: 'none' }]) {
    assert.throws(() => new BlastoClient({ ...config, ...invalid }))
  }
  const client = new BlastoClient({ ...config, fetch: () => ({ ok: true }) })
  assert.ok(!client.reportBug('  '))
  assert.ok(!client.reportBug({ get title() { throw Error() } }))
  assert.ok(!client.reportBug('large', { entries: Array(10).fill('x'.repeat(7000)) }))
  const circular = {}
  circular.foo = circular
  assert.ok(client.reportBug('cycle', circular))
  assert.equal(await client.flush(), 1)
})

test('overflow policies, window expiry and fixed rate budget', () => {
  for (const dropPolicy of ['drop-oldest', 'drop-newest']) {
    const q = new BackpressureQueue({ maxQueueSize: 1, dropPolicy })
    assert.ok(q.push('one', 'a', 0))
    assert.equal(q.push('two', 'b', 1), dropPolicy === 'drop-oldest')
    assert.equal(q.size, 1)
    assert.equal(q.shift(), dropPolicy === 'drop-oldest' ? 'two' : 'one')
  }
  const q = new BackpressureQueue({ dedupWindowMs: 20, maxPerMinute: 2 })
  assert.ok(q.push(1, 'a', 0))
  assert.ok(!q.push(2, 'a', 19))
  assert.ok(q.push(3, 'a', 20))
  assert.ok(!q.push(4, 'b', 21))
  assert.ok(q.push(5, 'b', 60000))
})

test('abort, network and HTTP failures do not poison later sends', async () => {
  let signal
  const outcomes = [() => new Promise(() => {}), () => { throw Error() }, () => ({ ok: false }), () => ({ ok: true })]
  const client = new BlastoClient({ ...config, timeoutMs: 10, fetch: (_, opts) => {
    signal ??= opts.signal
    return outcomes.shift()()
  } })
  for (const title of ['one', 'two', 'three', 'four']) client.reportBug(title)
  assert.equal(await client.flush(), 1)
  assert.equal(signal.aborted, true)
})

test('beacon only uses a same-origin relay, with sanitized content and no key', async t => {
  const originals = ['location', 'navigator'].map(k => [k, Object.getOwnPropertyDescriptor(globalThis, k)])
  t.after(() => {
    for (const [k, desc] of originals) {
      if (desc) Object.defineProperty(globalThis, k, desc)
      else delete globalThis[k]
    }
  })
  const beacons = []
  Object.defineProperty(globalThis, 'location', { configurable: true, value: { origin: 'https://app.test' } })
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: {
    sendBeacon: (url, body) => beacons.push([url, body])
  } })
  assert.throws(() => new BlastoClient({ ...config, beaconUrl: 'https://other.test' }))
  const client = new BlastoClient({ ...config, beaconUrl: '/reports' })
  client.reportBug('bad a@b.com')
  await client.flushBeacon()
  assert.equal(beacons[0][0], 'https://app.test/reports/api/intake/bugs')
  assert.doesNotMatch(await beacons[0][1].text(), /tenant-intake|a@b.com/)
  const direct = new BlastoClient({ ...config, fetch: () => ({ ok: true }) })
  direct.reportBug('direct')
  assert.equal(await direct.flushBeacon(), 1)
  assert.equal(beacons.length, 1)
  navigator.sendBeacon = () => false
  const fallback = new BlastoClient({ ...config, beaconUrl: '/reports', fetch: () => ({ ok: true }) })
  fallback.reportBug('retry with fetch')
  assert.equal(await fallback.flushBeacon(), 1)
})
