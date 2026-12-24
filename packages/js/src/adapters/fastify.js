import { capture } from './common.js'

export async function blastoPlugin(server, { client }) {
  server.addHook('onError', async (request, reply, error) => {
    capture(client, error, request)
  })
}

// Install in the registering scope so sibling routes see the hook.
blastoPlugin[Symbol.for('skip-override')] = true
export default blastoPlugin
