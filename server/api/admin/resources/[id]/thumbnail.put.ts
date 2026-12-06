import { getStorage, readAllBytes } from '../../../../utils/storage'
import { putResourceRecord } from '../../../../utils/resource-store'
import { assetPrefixFor } from '../../../../utils/resource-files'
import { detectImageMime } from '../../../../utils/image-magic'
import { requireEditableResource } from '../../../../utils/resource-owner'
import { contentLength, requestStream } from '../../../../utils/upload-session'

const MAX_THUMB_BYTES = 512 * 1024

/**
 * PUT /api/admin/resources/<slug>/thumbnail with a small image body
 * (the uploader's browser renders a 640px WebP). Replaces any previous one.
 */
export default defineEventHandler(async (event) => {
  const { record } = await requireEditableResource(event)
  const length = contentLength(event)
  if (length === 0 || length > MAX_THUMB_BYTES) {
    throw createError({ statusCode: 413, statusMessage: 'Thumbnails must be between 1 byte and 512 KB' })
  }
  const bytes = await readAllBytes(requestStream(event), MAX_THUMB_BYTES + 1)
  const mime = detectImageMime(bytes)
  if (!mime) throw createError({ statusCode: 422, statusMessage: 'Thumbnail must be WebP, PNG or JPEG' })

  const ext = mime === 'image/jpeg' ? 'jpg' : mime.split('/')[1]
  const key = `${assetPrefixFor(record.slug)}/thumb/${Date.now().toString(36)}.${ext}`
  const storage = getStorage(event)
  await storage.put(key, bytes, mime)
  await putResourceRecord(event, { ...record, thumbKey: key })
  if (record.thumbKey && record.thumbKey !== key) await storage.delete(record.thumbKey).catch(() => undefined)
  return { ok: true }
})
