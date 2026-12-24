import type { BlastoClient } from '../index.js'

export function blastoPlugin(server: any, options: {client: BlastoClient}): Promise<void>
export default blastoPlugin
