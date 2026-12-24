import { existsSync } from 'node:fs'
import { parseArgs } from 'node:util'

// pack.js exists only in the source checkout. Never use a stale build here.
const checkout = existsSync(new URL('./pack.js', import.meta.url))
const { BlastoClient, Redactor } = await import(checkout ? '../../js/src/index.js' : './dist/index.js')

const usage = 'blasto report bug|feature --title TEXT [--description TEXT] [--context JSON] [--deny FIELD] [--dry-run]'

export async function run(args, env = process.env, output = console, send = globalThis.fetch) {
  if (args.includes('--help')) {
    output.log(usage)
    return 0
  }
  try {
    const { values, positionals } = parseArgs({
      args, allowPositionals: true,
      options: {
        title: { type: 'string' }, description: { type: 'string' }, context: { type: 'string' },
        deny: { type: 'string', multiple: true }, 'dry-run': { type: 'boolean' }
      }
    })
    if (positionals[0] === 'report') positionals.shift()
    const [type, title = values.title] = positionals
    if (!['bug', 'feature'].includes(type) || !title?.trim() || positionals.length > 2 ||
        (values.title && positionals.length > 1)) throw new Error()
    const context = JSON.parse(values.context ?? '{}')
    if (!context || typeof context !== 'object' || Array.isArray(context)) throw new Error()
    const denylist = [...(values.deny ?? []), ...(env.BLASTO_DENYLIST ?? '').split(',').filter(Boolean)]
    const intakeKey = env.BLASTO_INTAKE_KEY
    const report = { title, description: values.description, context }
    if (values['dry-run']) {
      output.log(JSON.stringify(new Redactor(denylist, intakeKey).redact(report)))
      return 0
    }
    const client = new BlastoClient({ coreUrl: env.BLASTO_CORE_URL, intakeKey, denylist, fetch: send,
      timeoutMs: Number(env.BLASTO_TIMEOUT_MS ?? 1500) })
    if (type === 'bug') client.reportBug(report)
    else client.submitFeatureRequest(report)
    if (await client.flush()) return 0
    output.error('Report could not be delivered.')
    return 1
  } catch {
    output.error(usage + '\nCheck arguments, BLASTO_CORE_URL and BLASTO_INTAKE_KEY.')
    return 2
  }
}
