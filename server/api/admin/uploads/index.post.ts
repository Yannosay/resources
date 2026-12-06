import { isResourceCategory } from '~~/shared/resource'
import { requireSession } from '../../../utils/auth/session'
import { getResourceRecord } from '../../../utils/resource-store'
import { sanitizeSlug } from '../../../utils/text'
import { createUploadSession, validateDeclaredFiles } from '../../../utils/upload-session'

/**
 * POST /api/admin/uploads
 * { purpose: 'create', slug, category, files: [{ path, size }] }
 * { purpose: 'replace', slug, files: [{ path, size }] }
 */
export default defineEventHandler(async (event) => {
  const session = await requireSession(event)
  const body = await readBody<{ purpose?: unknown; slug?: unknown; category?: unknown; files?: unknown }>(event)

  const slug = sanitizeSlug(body?.slug)
  if (!slug) throw createError({ statusCode: 422, statusMessage: 'Invalid slug: use lowercase letters, digits and single hyphens' })
  const existing = await getResourceRecord(event, slug)

  if (body?.purpose === 'replace') {
    if (!existing) throw createError({ statusCode: 404, statusMessage: 'Resource not found' })
    if (session.role !== 'admin' && existing.ownerUsername !== session.username) {
      throw createError({ statusCode: 403, statusMessage: 'You can only change your own resources' })
    }
    const files = validateDeclaredFiles(existing.category, body.files)
    const upload = await createUploadSession(event, { owner: session.username, purpose: 'replace', slug, category: existing.category, files })
    return { uploadId: upload.id, files: upload.files.map(f => ({ index: f.index, mode: f.mode, partCount: f.partCount ?? 1 })) }
  }

  if (existing) throw createError({ statusCode: 409, statusMessage: 'That slug is already in use' })
  if (!isResourceCategory(body?.category)) throw createError({ statusCode: 422, statusMessage: 'Invalid category' })
  const files = validateDeclaredFiles(body.category, body.files)
  const upload = await createUploadSession(event, { owner: session.username, purpose: 'create', slug, category: body.category, files })
  return { uploadId: upload.id, files: upload.files.map(f => ({ index: f.index, mode: f.mode, partCount: f.partCount ?? 1 })) }
})
