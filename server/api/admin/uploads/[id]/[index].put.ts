import { requireSession } from '../../../../utils/auth/session'
import { getStorage } from '../../../../utils/storage'
import { contentLength, expectedPartLength, loadUploadSession, requestStream } from '../../../../utils/upload-session'

/**
 * PUT /api/admin/uploads/<id>/<index>            whole file (single mode)
 * PUT /api/admin/uploads/<id>/<index>?part=<n>   one part (multipart mode), returns its etag
 * The body is streamed to R2; its length must match what was declared.
 */
export default defineEventHandler(async (event) => {
  const session = await requireSession(event)
  const upload = await loadUploadSession(event, String(getRouterParam(event, 'id')), session.username)
  const index = Number(getRouterParam(event, 'index'))
  const file = upload.files.find(f => f.index === index)
  if (!file) throw createError({ statusCode: 404, statusMessage: 'File not part of this upload' })

  const length = contentLength(event)
  const storage = getStorage(event)

  if (file.mode === 'single') {
    if (length !== file.size) throw createError({ statusCode: 422, statusMessage: `Expected ${file.size} bytes, got ${length}` })
    await storage.putStream(file.key, requestStream(event), length, file.contentType)
    return { ok: true }
  }

  const partNumber = Number(getQuery(event).part)
  if (!Number.isInteger(partNumber) || partNumber < 1 || partNumber > (file.partCount ?? 1)) {
    throw createError({ statusCode: 422, statusMessage: 'Invalid part number' })
  }
  const expected = expectedPartLength(file, partNumber)
  if (length !== expected) throw createError({ statusCode: 422, statusMessage: `Part ${partNumber} must be ${expected} bytes, got ${length}` })
  return await storage.uploadPart(file.key, file.multipartId!, partNumber, requestStream(event), length)
})
