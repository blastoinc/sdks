const test = require('node:test')
const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const { join } = require('node:path')
const Ajv = require('ajv/dist/2020')
const { load } = require('js-yaml')

const read = path => readFileSync(join(__dirname, '..', path), 'utf8')
const api = load(read('openapi.yaml'))
const ajv = new Ajv({ strict: true, formats: { uri: /^https?:\/\/.+/ } })
const schemas = new Map()
for (const name of ['bug-report', 'feature-request', 'intake-envelope']) {
  const path = './schemas/' + name + '.schema.json'
  const schema = JSON.parse(read(path))
  assert.equal(ajv.validateSchema(schema), true)
  schemas.set(path, schema.$id)
  ajv.addSchema(schema)
}

function request(path) {
  const schema = api.paths['/api/intake/' + path].post.requestBody.content['application/json'].schema
  return ajv.compile(JSON.parse(JSON.stringify(schema, (k, v) => k === '$ref' ? schemas.get(v) ?? v : v)))
}

test('OpenAPI 3.1 operations use tenant authentication and resolvable response references', () => {
  const spec = JSON.parse(read('../../spec/sdks.blastospec'))
  assert.equal(spec.version, 1)
  assert.equal(api.openapi, '3.1.0')
  assert.ok(api.info.title && api.info.version)
  assert.deepEqual(api.security, [{ bearer: [] }, { intakeKey: [] }])
  assert.equal(api.components.securitySchemes.bearer.scheme, 'bearer')
  assert.equal(api.components.securitySchemes.intakeKey.name, 'X-Blasto-Intake-Key')
  const ids = new Set()
  for (const [path, operations] of Object.entries(api.paths)) {
    const method = path.endsWith('/health') ? 'get' : 'post'
    assert.ok(spec.examples.some(e => e.rule.includes(method.toUpperCase() + ' ' + path)))
    const op = operations[method]
    assert.ok(op.operationId && !ids.has(op.operationId))
    ids.add(op.operationId)
    assert.equal(op.security, undefined)
    if (method === 'post') assert.equal(op.requestBody.required, true)
    assert.ok(op.responses['202'] || op.responses['200'])
    for (const response of Object.values(op.responses)) {
      const ref = response.$ref
      const value = ref ? ref.slice(2).split('/').reduce((v, k) => v[k], api) : response
      assert.ok(value.description)
      if (value.content) ajv.compile(value.content['application/json'].schema)
    }
  }
  assert.equal(ids.size, 7)
})

test('bug and feature schemas reject invalid input and discriminate batch entries', () => {
  const bug = { title: 'Checkout', exception: { type: 'Error', stack: '' }, context: { step: 3 } }
  const feature = { title: 'Saved carts', description: 'Keep items' }
  const bugs = request('bugs')
  const features = request('feature-requests')
  const batch = request('batch')
  assert.ok(bugs(bug))
  assert.ok(features(feature))
  assert.ok(!features(bug))
  for (const invalid of [{}, { title: 1 }, { title: '  ' }, { title: 'a', extra: 1 }]) {
    assert.ok(!bugs(invalid) && !features(invalid))
  }
  const items = [{ type: 'feature', payload: feature }, { type: 'bug', payload: bug }]
  assert.ok(batch({ items }))
  assert.ok(!batch({ items: [] }))
  assert.ok(!batch({ items: Array(101).fill(items[0]) }))
  assert.ok(!batch({ items: [{ type: 'feature', payload: bug }] }))
  assert.ok(!batch({ items: [{ type: 'other', payload: feature }] }))
})

test('attachment fields and OTLP log records match request schemas', () => {
  const sign = request('attachments/presign')
  const metadata = request('attachments/metadata')
  assert.ok(sign({ filename: 'view.png', sizeBytes: 32, contentType: 'image/png' }))
  assert.ok(!sign({ filename: 'a' }))
  assert.ok(metadata({ attachmentId: 'a', reportId: 'r' }))
  assert.ok(!metadata({ reportId: 'r' }))
  const logs = request('otlp/v1/logs')
  assert.ok(logs(JSON.parse(read('otlp/otlp-example.json'))))
  assert.ok(!logs({ resourceLogs: [{}] }))
})
