import { requireAdminSession } from '../../../utils/auth/session'
import { getStorage } from '../../../utils/storage'
import { findOrphans } from '../../../utils/storage-maintenance'
import { recordAudit } from '../../../utils/audit'

/** POST: delete unreferenced objects older than 24 hours (recomputed, not taken from the client). */
export default defineEventHandler(async (event) => {
  const session = await requireAdminSession(event)
  const report = await findOrphans(event)
  const storage = getStorage(event)
  let deleted = 0
  for (let i = 0; i < report.orphans.length; i += 50) {
    const batch = report.orphans.slice(i, i + 50)
    await Promise.all(batch.map(o => storage.delete(o.key).then(() => { deleted += 1 }, () => undefined)))
  }
  recordAudit(event, 'storage.cleaned', { actor: session.username, details: { deleted, bytes: report.orphanBytes } })
  return { deleted, bytes: report.orphanBytes, truncated: report.truncated }
})
