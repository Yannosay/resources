import { requireAdminSession } from '../../../utils/auth/session'
import { listAudit } from '../../../utils/audit'

/** GET /api/admin/audit?cursor=&limit= (admins only), newest first. */
export default defineEventHandler(async (event) => {
  await requireAdminSession(event)
  const query = getQuery(event)
  const limit = Math.min(100, Math.max(1, Number(query.limit) || 50))
  const cursor = typeof query.cursor === 'string' && query.cursor.length < 2048 ? query.cursor : undefined
  setHeader(event, 'Cache-Control', 'private, no-store')
  return await listAudit(event, { limit, cursor })
})
