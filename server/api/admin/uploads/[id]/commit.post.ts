import { CATEGORY_DEFS, extensionOfName, parseTags } from '~~/shared/resource'
import { requireSession } from '../../../../utils/auth/session'
import { getStorage } from '../../../../utils/storage'
import { getResourceRecord, putResourceRecord, type ResourceRecord } from '../../../../utils/resource-store'
import { assetPrefixFor, readManifest, writeManifest, type ManifestFile, type UploadKind } from '../../../../utils/resource-files'
import { sanitizeMultiline, sanitizePlain } from '../../../../utils/text'
import { assertValidDraft, validateLicense, validateMetadata, validateStatus, validateVisibility } from '../../../../utils/validation'
import { deleteUploadSession, discardUploadedObjects, loadUploadSession } from '../../../../utils/upload-session'
import { recordAudit } from '../../../../utils/audit'

/**
 * POST /api/admin/uploads/<id>/commit
 *
 * Create uploads take the resource details in the body:
 *   { title, description, visibility, status, license, tags, attribution, metadata }
 * Replace uploads take no body; the resource's files are swapped and the
 * previous objects deleted.
 */
export default defineEventHandler(async (event) => {
  const session = await requireSession(event)
  const upload = await loadUploadSession(event, String(getRouterParam(event, 'id')), session.username)
  const storage = getStorage(event)

  // Every declared file must exist in R2 with exactly the declared size.
  const heads = await Promise.all(upload.files.map(f => storage.head(f.key)))
  const missing = upload.files.filter((f, i) => !heads[i] || heads[i]!.size !== f.size)
  if (missing.length > 0) {
    throw createError({ statusCode: 409, statusMessage: `Not uploaded yet: ${missing.slice(0, 3).map(f => f.path).join(', ')}` })
  }

  const manifestFiles: ManifestFile[] = upload.files.map(f => ({
    index: f.index,
    key: f.key,
    originalPath: f.path,
    size: f.size,
    mimeType: f.contentType,
    extension: extensionOfName(f.path)
  }))
  const totalSize = manifestFiles.reduce((sum, f) => sum + f.size, 0)
  const primary = manifestFiles[0]!
  const def = CATEGORY_DEFS[upload.category]
  const uploadKind: UploadKind = manifestFiles.length > 1 ? 'multi-file' : def.upload.kind
  const now = new Date().toISOString()

  if (upload.purpose === 'create') {
    if (await getResourceRecord(event, upload.slug)) {
      await discardUploadedObjects(event, upload)
      await deleteUploadSession(event, upload.id)
      throw createError({ statusCode: 409, statusMessage: 'That slug was taken while you were uploading' })
    }
    const body = await readBody<Record<string, unknown>>(event)
    // Checked before anything is written, so an invalid form never creates a resource.
    assertValidDraft(upload.category, {
      title: body?.title, description: body?.description, visibility: body?.visibility,
      status: body?.status, license: body?.license, tags: body?.tags,
      attribution: body?.attribution, metadata: body?.metadata
    })
    const title = sanitizePlain(body?.title, 200)
    if (!title) throw createError({ statusCode: 422, statusMessage: 'Title is required' })
    const status = validateStatus(body?.status)

    await writeManifest(event, {
      version: 1, slug: upload.slug, uploadKind, primaryIndex: 0,
      coverKey: null, coverMimeType: null, files: manifestFiles, totalSize, createdAt: now
    })
    const record: ResourceRecord = {
      slug: upload.slug,
      title,
      description: sanitizeMultiline(body?.description ?? '', 2000),
      category: upload.category,
      visibility: validateVisibility(body?.visibility),
      status,
      license: validateLicense(body?.license),
      tags: parseTags(body?.tags),
      attribution: sanitizeMultiline(body?.attribution ?? '', 1000),
      metadata: validateMetadata(upload.category, body?.metadata),
      size: totalSize,
      fileCount: manifestFiles.length,
      uploadKind,
      mimeType: primary.mimeType,
      extension: primary.extension,
      originalFilename: primary.originalPath,
      primaryFileKey: primary.key,
      coverKey: null,
      coverMimeType: null,
      thumbKey: null,
      assetPrefix: assetPrefixFor(upload.slug),
      storageKey: '',
      ownerUsername: session.username,
      downloads: 0,
      uploadedAt: now,
      updatedAt: now,
      publishedAt: status === 'published' ? now : null
    }
    await putResourceRecord(event, record)
    await deleteUploadSession(event, upload.id)
    recordAudit(event, 'resource.created', {
      actor: session.username, target: upload.slug,
      details: { files: manifestFiles.length, bytes: totalSize, visibility: record.visibility, status }
    })
    return { ok: true, slug: upload.slug }
  }

  // Replace the files of an existing resource.
  const record = await getResourceRecord(event, upload.slug)
  if (!record) throw createError({ statusCode: 404, statusMessage: 'Resource no longer exists' })
  if (session.role !== 'admin' && record.ownerUsername !== session.username) {
    throw createError({ statusCode: 403, statusMessage: 'You can only change your own resources' })
  }
  const previous = await readManifest(event, upload.slug)
  await writeManifest(event, {
    version: 1, slug: upload.slug, uploadKind, primaryIndex: 0,
    coverKey: record.coverKey, coverMimeType: record.coverMimeType,
    files: manifestFiles, totalSize, createdAt: previous?.createdAt ?? now
  })
  await putResourceRecord(event, {
    ...record,
    size: totalSize,
    fileCount: manifestFiles.length,
    uploadKind,
    mimeType: primary.mimeType,
    extension: primary.extension,
    originalFilename: primary.originalPath,
    primaryFileKey: primary.key,
    assetPrefix: assetPrefixFor(upload.slug),
    storageKey: '',
    // Without a cover the thumbnail was made from the old files; the editor regenerates it.
    thumbKey: record.coverKey ? record.thumbKey : null,
    updatedAt: now
  })
  if (!record.coverKey && record.thumbKey) await storage.delete(record.thumbKey).catch(() => undefined)
  const keep = new Set(manifestFiles.map(f => f.key))
  const stale = [...(previous?.files.map(f => f.key) ?? []), record.storageKey].filter(k => k && !keep.has(k))
  await Promise.all(stale.map(k => storage.delete(k).catch(() => undefined)))
  await deleteUploadSession(event, upload.id)
  recordAudit(event, 'resource.files_replaced', {
    actor: session.username, target: upload.slug,
    details: { files: manifestFiles.length, bytes: totalSize, removed: stale.length }
  })
  return { ok: true, slug: upload.slug }
})
