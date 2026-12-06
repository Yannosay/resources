import { getKV } from '../../utils/storage'

/**
 * Development only: wipe users, sessions, invites and rate limits so the
 * bootstrap flow can be tested again. In production builds this handler
 * always answers 404; the check is on the build, not on request headers.
 */
export default defineEventHandler(async (event) => {
  if (!import.meta.dev) {
    throw createError({ statusCode: 404, statusMessage: 'Not found' })
  }

  const kv = getKV(event)
  const cleared: Record<string, number> = {}
  for (const prefix of ['user:', 'session:', 'invite:', 'rl:']) {
    const keys = await kv.list(prefix)
    for (const key of keys) await kv.delete(key)
    cleared[prefix] = keys.length
  }
  await kv.delete('bootstrap:consumed')
  return { ok: true, cleared }
})
