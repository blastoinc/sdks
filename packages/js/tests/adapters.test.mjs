import test from 'node:test'
import assert from 'node:assert/strict'
import { requestMiddleware, errorMiddleware } from '@blasto/sdk/express'
import fastify from '@blasto/sdk/fastify'
import { BlastoExceptionFilter, BlastoInterceptor } from '@blasto/sdk/nestjs'
import { blastoMiddleware } from '@blasto/sdk/hono'
import { createOnRequestError, withRoute, withApiRoute, withPagesError } from '@blasto/sdk/nextjs'
import { errorMiddleware as koa } from '@blasto/sdk/koa'
import { installBrowser, captureScreenshot } from '@blasto/sdk/browser'
import { createErrorBoundary } from '@blasto/sdk/react'
import { createBlastoPlugin } from '@blasto/sdk/vue'

function mock() {
  const calls = []
  return { calls, captureException(...args) { calls.push(args) }, flush: async () => 4 }
}
const req = { method: 'GET', route: { path: '/orders/:id' }, headers: { cookie: 'private' } }
const failure = new Error('test')
const fail = () => { throw failure }

test('Express populates locals, passes the original error and omits headers', () => {
  const client = mock()
  const res = { locals: {} }
  const calls = []
  requestMiddleware(client)(req, res, () => calls.push('next'))
  errorMiddleware(client)(failure, req, res, err => calls.push(err))
  assert.deepEqual(calls, ['next', failure])
  assert.equal(res.locals.blasto.client, client)
  assert.deepEqual(client.calls, [[failure, { method: 'GET', route: '/orders/:id' }]])
})

test('Fastify registers an async onError hook', async () => {
  const client = mock()
  const hooks = {}
  await fastify({ addHook: (k, fn) => { hooks[k] = fn } }, { client })
  await hooks.onError(req, {}, failure)
  assert.equal(client.calls[0][0], failure)
})

test('Nest filter delegates and interceptor observes errors without swallowing them', () => {
  const client = mock()
  const host = { switchToHttp: () => ({ getRequest: () => req }) }
  const filter = new BlastoExceptionFilter(client, { catch: e => e })
  assert.equal(filter.catch(failure, host), failure)
  const interceptor = new BlastoInterceptor(client, observer => observer)
  const result = interceptor.intercept(host, { handle: () => ({ pipe(tap) { tap.error(failure); return 42 } }) })
  assert.equal(result, 42)
  assert.throws(() => interceptor.intercept(host, { handle: fail }), failure)
  assert.equal(client.calls.length, 3)
})

test('Hono tracks handled and thrown failures and extends the worker lifetime', async () => {
  const client = mock()
  const work = []
  const ctx = { req, executionCtx: { waitUntil: p => work.push(p) } }
  await assert.rejects(blastoMiddleware(client)(ctx, fail), failure)
  await blastoMiddleware(client)({ ...ctx, error: failure }, async () => {})
  assert.deepEqual(await Promise.all(work), [4, 4])
  assert.equal(client.calls.length, 2)
})

test('Next.js app and pages hooks preserve results, arguments and errors', async () => {
  const client = mock()
  await createOnRequestError(client)(failure, req, { routePath: '/app' })
  for (const wrap of [withRoute, withApiRoute]) {
    assert.equal(await wrap(client, (_, n) => n)(req, 123), 123)
    await assert.rejects(wrap(client, fail)(req), failure)
  }
  assert.equal(withPagesError(client, ctx => ctx.err)({ req, err: failure }), failure)
  assert.equal(client.calls.length, 4)
  assert.equal(client.calls[0][1].route, '/app')
})

test('Koa propagates errors', async () => {
  const client = mock()
  await assert.rejects(koa(client)({ request: req }, fail), failure)
  assert.equal(client.calls[0][0], failure)
})

test('browser listeners capture errors and rejections and can be removed', () => {
  const client = mock()
  const target = new EventTarget()
  let beacon = 0
  client.flushBeacon = () => beacon++
  const remove = installBrowser(client, target)
  target.dispatchEvent(Object.assign(new Event('error'), { error: failure }))
  target.dispatchEvent(Object.assign(new Event('unhandledrejection'), { reason: failure }))
  target.dispatchEvent(new Event('pagehide'))
  remove()
  target.dispatchEvent(new Event('error'))
  assert.equal(client.calls.length, 2)
  assert.equal(beacon, 1)
})

test('screenshots require opt-in, mask scaled private regions and fail closed', async () => {
  const fills = []
  const ctx = { drawImage() {}, fillRect: (...args) => fills.push(args) }
  const root = {
    ownerDocument: { createElement: () => ({ getContext: () => ctx, toDataURL: () => 'masked' }) },
    getBoundingClientRect: () => ({ width: 100, height: 50, left: 0, top: 10 }),
    matches: () => false,
    querySelectorAll(selector) {
      assert.match(selector, /input.*\.pii/)
      return [{ getBoundingClientRect: () => ({ left: 10, top: 20, width: 30, height: 5 }) }]
    }
  }
  assert.equal(await captureScreenshot(root), null)
  assert.equal(await captureScreenshot(root, { enabled: true, maskSelectors: ['.pii'],
    render: async () => ({ width: 200, height: 100 }) }), 'masked')
  assert.deepEqual(fills[0], [18, 18, 64, 14])
  assert.equal(await captureScreenshot(root, { enabled: true, render: fail }), null)
})

test('React boundary renders fallback and Vue preserves the prior handler', () => {
  const client = mock()
  const Boundary = createErrorBoundary({ Component: class {} }, client)
  const instance = new Boundary()
  instance.props = { children: 'ok', fallback: 'failed' }
  assert.equal(instance.render(), 'ok')
  instance.componentDidCatch(failure, { componentStack: 'stack' })
  instance.state = Boundary.getDerivedStateFromError()
  assert.equal(instance.render(), 'failed')
  const app = { config: { errorHandler: e => e } }
  createBlastoPlugin(client).install(app)
  assert.equal(app.config.errorHandler(failure, {}, 'test'), failure)
  assert.equal(client.calls.length, 2)
})
