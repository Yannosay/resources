import { requireAdminSession } from '../../../utils/auth/session'
import { findOrphans } from '../../../utils/storage-maintenance'

/** GET: dry run. Reports unreferenced objects older than 24 hours. */
export default defineEventHandler(async (event) => {
  await requireAdminSession(event)
  const report = await findOrphans(event)
  setHeader(event, 'Cache-Control', 'private, no-store')
  return {
    scanned: report.scanned,
    orphanCount: report.orphans.length,
    orphanBytes: report.orphanBytes,
    truncated: report.truncated,
    sample: report.orphans.slice(0, 20).map(o => ({ key: o.key, size: o.size, uploaded: new Date(o.uploaded).toISOString() }))
  }
})
