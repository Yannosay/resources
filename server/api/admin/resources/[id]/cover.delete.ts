import { getStorage } from '../../../../utils/storage'
import { putResourceRecord } from '../../../../utils/resource-store'
import { requireEditableResource } from '../../../../utils/resource-owner'
import { recordAudit } from '../../../../utils/audit'

/** DELETE /api/admin/resources/<slug>/cover */
export default defineEventHandler(async (event) => {
  const { session, record } = await requireEditableResource(event)
  if (!record.coverKey) return { ok: true }
  // The thumbnail was most likely made from this cover, so it goes too.
  await putResourceRecord(event, { ...record, coverKey: null, coverMimeType: null, thumbKey: null, updatedAt: new Date().toISOString() })
  await getStorage(event).delete(record.coverKey).catch(() => undefined)
  if (record.thumbKey) await getStorage(event).delete(record.thumbKey).catch(() => undefined)
  recordAudit(event, 'resource.cover_changed', { actor: session.username, target: record.slug, details: { action: 'removed' } })
  return { ok: true }
})
