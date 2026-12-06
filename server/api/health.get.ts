import { getKV, getStorage } from '../utils/storage'

/**
 * GET /api/health for uptime monitoring. Performs one cheap KV read and one
 * R2 head; reports which storage is reachable without exposing data.
 */
export default defineEventHandler(async (event) => {
  setHeader(event, 'Cache-Control', 'no-store')
  const [kv, r2] = await Promise.all([
    getKV(event).get('bootstrap:consumed').then(() => true, () => false),
    getStorage(event).head('health-check-nonexistent').then(() => true, () => false)
  ])
  if (!kv || !r2) setResponseStatus(event, 503)
  return { ok: kv && r2, kv, r2, time: new Date().toISOString() }
})
