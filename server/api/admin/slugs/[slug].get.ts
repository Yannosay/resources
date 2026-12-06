import { slugProblem } from '~~/shared/resource'
import { requireSession } from '../../../utils/auth/session'
import { getResourceRecord } from '../../../utils/resource-store'

/** GET /api/admin/slugs/<slug>: whether a new resource can use this slug. */
export default defineEventHandler(async (event) => {
  await requireSession(event)
  setHeader(event, 'Cache-Control', 'private, no-store')
  const slug = String(getRouterParam(event, 'slug') ?? '')
  const problem = slugProblem(slug)
  if (problem) return { available: false, reason: problem }
  if (await getResourceRecord(event, slug)) return { available: false, reason: 'Another resource already uses this slug.' }
  return { available: true, reason: null }
})
