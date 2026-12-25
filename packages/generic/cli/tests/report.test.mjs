import test from 'node:test'
import assert from 'node:assert/strict'
import { run } from '../report.js'

const env = { BLASTO_CORE_URL: 'https://example.test/', BLASTO_INTAKE_KEY: 'tenant-123', BLASTO_DENYLIST: 'owner' }

test('dry run works offline and redacts credentials, personal data and denied fields', async () => {
  let output
  const rc = await run(['report', 'bug', '--title', 'test name@host.test',
    '--description', 'Bearer verysecret', '--context', '{"uid":"unique","cookie":"token","owner":"fullname"}',
    '--deny', 'uid', '--dry-run'], { BLASTO_DENYLIST: 'owner' }, { log: text => { output = text } })
  assert.equal(rc, 0)
  assert.doesNotMatch(output, /name@|verysecret|unique|token|fullname/)
  assert.equal(JSON.parse(output).context.uid, '[REDACTED]')
})

test('both commands use authenticated JSON and exit successfully', async () => {
  for (const kind of ['bug', 'feature']) {
    let sent
    const rc = await run(['report', kind, '--title', 'Please fix', '--context', '{"owner":"private"}'],
      env, console, async (url, opts) => { sent = { url, ...opts }; return { ok: true } })
    assert.equal(rc, 0)
    assert.equal(sent.url, 'https://example.test/api/intake/' + (kind === 'bug' ? 'bugs' : 'feature-requests'))
    assert.equal(sent.headers.Authorization, 'Bearer tenant-123')
    assert.equal(JSON.parse(sent.body).context.owner, '[REDACTED]')
  }
})

test('errors have stable status codes and never echo secrets', async () => {
  const messages = []
  const output = { error: msg => messages.push(msg), log: msg => messages.push(msg) }
  const args = ['feature', 'tenant-123']
  assert.equal(await run(args, {}, output), 2)
  assert.equal(await run([...args, '--context', 'bad'], env, output), 2)
  assert.equal(await run(args, env, output, () => { throw Error('tenant-123') }), 1)
  assert.equal(await run(args, env, output, () => ({ ok: false })), 1)
  assert.equal(await run([...args, '--dry-run'], env, output), 0)
  assert.doesNotMatch(messages.join(), /tenant-123/)
})
