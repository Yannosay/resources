import type { H3Event } from 'h3'
import type { ResourceCategory } from '~~/shared/resource'
import { CATEGORY_DEFS, UPLOAD_LIMITS, fileTypeFor, isAcceptedFile } from '~~/shared/resource'
import { getKV, getStorage } from './storage'
import { assetPrefixFor, sanitizeRelativePath, sanitizeSegment } from './resource-files'

/*
 * Direct uploads
 *
 *   1. POST /api/admin/uploads                       declare the files; get an upload id
 *   2. PUT  /api/admin/uploads/<id>/<index>          small file: whole body, streamed to R2
 *      PUT  /api/admin/uploads/<id>/<index>?part=n   large file: one multipart part
 *      POST /api/admin/uploads/<id>/<index>/complete large file: finish the multipart upload
 *   3. POST /api/admin/uploads/<id>/commit           verify every object, then create the
 *                                                    resource or swap its files
 *
 * Bodies stream into R2 without being buffered in the Worker, so file size
 * is limited by UPLOAD_LIMITS rather than by Worker memory. Objects are
 * written under resources/<slug>/files/<upload id>-..., where the random
 * upload id keeps concurrent or abandoned uploads from touching live files.
 */

export type UploadPurpose = 'create' | 'replace'

export interface UploadSessionFile {
  index: number
  path: string
  size: number
  key: string
  contentType: string
  mode: 'single' | 'multipart'
  multipartId?: string
  partCount?: number
}

export interface UploadSession {
  id: string
  owner: string
  purpose: UploadPurpose
  slug: string
  category: ResourceCategory
  files: UploadSessionFile[]
  createdAt: string
}

const SESSION_TTL_SECONDS = 24 * 60 * 60

export function partCountFor(size: number): number {
  return Math.max(1, Math.ceil(size / UPLOAD_LIMITS.PART_BYTES))
}

export function expectedPartLength(file: UploadSessionFile, partNumber: number): number {
  const count = partCountFor(file.size)
  if (partNumber < count) return UPLOAD_LIMITS.PART_BYTES
  return file.size - UPLOAD_LIMITS.PART_BYTES * (count - 1)
}

export interface DeclaredFile { path: unknown; size: unknown }

/** Validate declared files against category rules and limits. Throws 422 on violation. */
export function validateDeclaredFiles(category: ResourceCategory, declared: unknown): Array<{ path: string; size: number }> {
  if (!Array.isArray(declared) || declared.length === 0) {
    throw createError({ statusCode: 422, statusMessage: 'At least one file is required' })
  }
  const def = CATEGORY_DEFS[category]
  const maxFiles = Math.min(def.upload.maxFiles, UPLOAD_LIMITS.MAX_FILES)
  if (declared.length > maxFiles) {
    throw createError({ statusCode: 422, statusMessage: `${def.label} accepts at most ${maxFiles} file${maxFiles === 1 ? '' : 's'}` })
  }

  const files = declared.map((raw: DeclaredFile) => {
    const path = sanitizeRelativePath(String(raw?.path ?? ''))
    const size = Number(raw?.size)
    if (!Number.isInteger(size) || size <= 0) {
      throw createError({ statusCode: 422, statusMessage: `"${path}" is empty` })
    }
    if (size > UPLOAD_LIMITS.MAX_FILE_BYTES) {
      throw createError({ statusCode: 413, statusMessage: `"${path}" is larger than ${UPLOAD_LIMITS.MAX_FILE_BYTES / 1024 ** 3} GB` })
    }
    if (!isAcceptedFile(category, path)) {
      throw createError({ statusCode: 422, statusMessage: `"${path}" is not an accepted file type for ${def.label}` })
    }
    return { path, size }
  })

  const total = files.reduce((sum, f) => sum + f.size, 0)
  if (total > UPLOAD_LIMITS.MAX_RESOURCE_BYTES) {
    throw createError({ statusCode: 413, statusMessage: `Total size exceeds ${UPLOAD_LIMITS.MAX_RESOURCE_BYTES / 1024 ** 3} GB` })
  }
  return files
}

export async function createUploadSession(
  event: H3Event,
  input: { owner: string; purpose: UploadPurpose; slug: string; category: ResourceCategory; files: Array<{ path: string; size: number }> }
): Promise<UploadSession> {
  const id = crypto.randomUUID().replace(/-/g, '')
  const storage = getStorage(event)
  const prefix = `${assetPrefixFor(input.slug)}/files/${id.slice(0, 12)}`

  const files: UploadSessionFile[] = []
  try {
    for (const [index, f] of input.files.entries()) {
      const key = `${prefix}-${index}-${sanitizeSegment(f.path)}`
      const contentType = fileTypeFor(f.path).mime
      if (f.size > UPLOAD_LIMITS.SINGLE_PUT_MAX_BYTES) {
        const multipartId = await storage.createMultipart(key, contentType)
        files.push({ index, path: f.path, size: f.size, key, contentType, mode: 'multipart', multipartId, partCount: partCountFor(f.size) })
      } else {
        files.push({ index, path: f.path, size: f.size, key, contentType, mode: 'single' })
      }
    }
  } catch (error) {
    await Promise.all(files.filter(f => f.multipartId).map(f => storage.abortMultipart(f.key, f.multipartId!)))
    throw error
  }

  const session: UploadSession = {
    id,
    owner: input.owner,
    purpose: input.purpose,
    slug: input.slug,
    category: input.category,
    files,
    createdAt: new Date().toISOString()
  }
  await getKV(event).set(`upload:${id}`, session, { ttl: SESSION_TTL_SECONDS })
  return session
}

/** Load an upload session owned by the current user, or throw 404. */
export async function loadUploadSession(event: H3Event, id: string, username: string): Promise<UploadSession> {
  if (!/^[a-f0-9]{32}$/.test(id)) throw createError({ statusCode: 404, statusMessage: 'Upload not found' })
  const session = await getKV(event).get<UploadSession>(`upload:${id}`)
  if (!session || session.owner !== username) throw createError({ statusCode: 404, statusMessage: 'Upload not found or expired' })
  return session
}

export async function deleteUploadSession(event: H3Event, id: string): Promise<void> {
  await getKV(event).delete(`upload:${id}`)
}

/** Remove everything an abandoned or failed upload wrote. */
export async function discardUploadedObjects(event: H3Event, session: UploadSession): Promise<void> {
  const storage = getStorage(event)
  await Promise.all(session.files.map(async (f) => {
    if (f.multipartId) await storage.abortMultipart(f.key, f.multipartId)
    await storage.delete(f.key).catch(() => undefined)
  }))
}

export function contentLength(event: H3Event): number {
  const value = Number(getRequestHeader(event, 'content-length'))
  if (!Number.isInteger(value) || value < 0) {
    throw createError({ statusCode: 411, statusMessage: 'Content-Length required' })
  }
  return value
}

export function requestStream(event: H3Event): ReadableStream<Uint8Array> {
  const stream = getRequestWebStream(event)
  if (!stream) throw createError({ statusCode: 400, statusMessage: 'Request body required' })
  return stream as ReadableStream<Uint8Array>
}
