import { UPLOAD_LIMITS } from '~~/shared/resource'
import { getStorage, readAllBytes } from '../../../../utils/storage'
import { putResourceRecord } from '../../../../utils/resource-store'
import { assetPrefixFor } from '../../../../utils/resource-files'
import { detectImageMime } from '../../../../utils/image-magic'
import { requireEditableResource } from '../../../../utils/resource-owner'
import { contentLength, requestStream } from '../../../../utils/upload-session'
import { recordAudit } from '../../../../utils/audit'

/** PUT /api/admin/resources/<slug>/cover with the raw image as the body. */
export default defineEventHandler(async (event) => {
  const { session, record } = await requireEditableResource(event)
  const length = contentLength(event)
  if (length === 0) throw createError({ statusCode: 422, statusMessage: 'Empty image' })
  if (length > UPLOAD_LIMITS.MAX_COVER_BYTES) throw createError({ statusCode: 413, statusMessage: 'Cover images can be at most 10 MB' })

  const bytes = await readAllBytes(requestStream(event), UPLOAD_LIMITS.MAX_COVER_BYTES + 1)
  const mime = detectImageMime(bytes)
  if (!mime) throw createError({ statusCode: 422, statusMessage: 'Cover must be a PNG, JPEG, GIF or WebP image' })

  const ext = mime === 'image/jpeg' ? 'jpg' : mime.split('/')[1]
  const key = `${assetPrefixFor(record.slug)}/cover/${Date.now().toString(36)}.${ext}`
  const storage = getStorage(event)
  await storage.put(key, bytes, mime)
  const previous = record.coverKey
  // A new cover means a new thumbnail; the editor's browser renders it next.
  await putResourceRecord(event, { ...record, coverKey: key, coverMimeType: mime, thumbKey: null, updatedAt: new Date().toISOString() })
  if (previous && previous !== key) await storage.delete(previous).catch(() => undefined)
  if (record.thumbKey) await storage.delete(record.thumbKey).catch(() => undefined)
  recordAudit(event, 'resource.cover_changed', { actor: session.username, target: record.slug, details: { action: 'set', bytes: bytes.byteLength } })
  return { ok: true, coverUrl: `/c/${record.slug}` }
})
