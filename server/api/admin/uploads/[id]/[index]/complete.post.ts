import { requireSession } from '../../../../../utils/auth/session'
import { getStorage } from '../../../../../utils/storage'
import { loadUploadSession } from '../../../../../utils/upload-session'

/** POST /api/admin/uploads/<id>/<index>/complete { parts: [{ partNumber, etag }] } */
export default defineEventHandler(async (event) => {
  const session = await requireSession(event)
  const upload = await loadUploadSession(event, String(getRouterParam(event, 'id')), session.username)
  const file = upload.files.find(f => f.index === Number(getRouterParam(event, 'index')))
  if (!file || file.mode !== 'multipart') throw createError({ statusCode: 404, statusMessage: 'Not a multipart file of this upload' })

  const body = await readBody<{ parts?: unknown }>(event)
  const parts = Array.isArray(body?.parts) ? body.parts : []
  const clean = parts
    .map((p: { partNumber?: unknown; etag?: unknown }) => ({ partNumber: Number(p?.partNumber), etag: String(p?.etag ?? '') }))
    .filter(p => Number.isInteger(p.partNumber) && p.etag.length > 0 && p.etag.length < 200)
  if (clean.length !== file.partCount) {
    throw createError({ statusCode: 422, statusMessage: `Expected ${file.partCount} parts, got ${clean.length}` })
  }
  await getStorage(event).completeMultipart(file.key, file.multipartId!, clean)
  return { ok: true }
})
