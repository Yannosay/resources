import { listResourceRecords } from '../../utils/resource-store'
import { requireSession } from '../../utils/auth/session'

/** Totals for the dashboard: all resources for admins, own resources for members. */
export default defineEventHandler(async (event) => {
  const session = await requireSession(event)
  const records = (await listResourceRecords(event))
    .filter(r => session.role === 'admin' || r.ownerUsername === session.username)

  return {
    scope: session.role === 'admin' ? 'all' : 'own',
    totalResources: records.length,
    publicResources: records.filter(r => r.visibility === 'general' && r.status === 'published').length,
    internResources: records.filter(r => r.visibility === 'intern').length,
    closedResources: records.filter(r => r.visibility === 'closed').length,
    drafts: records.filter(r => r.status === 'draft').length,
    totalBytes: records.reduce((sum, r) => sum + r.size, 0),
    totalDownloads: records.reduce((sum, r) => sum + r.downloads, 0)
  }
})
