import { fileTypeFor } from '~~/shared/resource'
import { getResourceRecord } from '../../../../utils/resource-store'
import { getStorage, readAllBytes } from '../../../../utils/storage'
import { resolveFiles } from '../../../../utils/resource-files'
import { canFetchFile, getViewer, notFound } from '../../../../utils/resource-access'
import { slugParam } from '../../../../utils/resource-route'

const MAX_PREVIEW_BYTES = 256 * 1024

/**
 * GET /api/public/resources/<slug>/text?file=<n>
 * First 256 KB of a text file, decoded, for the in-page source viewer.
 */
export default defineEventHandler(async (event) => {
  const slug = slugParam(event)
  const record = await getResourceRecord(event, slug)
  if (!record) notFound()
  const viewer = await getViewer(event)
  if (!canFetchFile(record, viewer)) notFound()

  const index = Number(getQuery(event).file ?? 0)
  const files = await resolveFiles(event, record)
  const file = files.find(f => f.index === index)
  if (!file) throw createError({ statusCode: 404, statusMessage: 'File not found' })

  const type = fileTypeFor(file.path)
  if (type.kind !== 'text' && type.kind !== 'markdown') {
    throw createError({ statusCode: 415, statusMessage: 'Not a text file' })
  }

  const object = await getStorage(event).get(file.key, { range: { offset: 0, length: MAX_PREVIEW_BYTES } })
  if (!object) throw createError({ statusCode: 404, statusMessage: 'File not found' })
  const bytes = await readAllBytes(object.body, MAX_PREVIEW_BYTES)
  if (bytes.subarray(0, 8000).includes(0)) {
    throw createError({ statusCode: 415, statusMessage: 'Binary file' })
  }

  setHeader(event, 'Cache-Control', viewer.isMember ? 'private, no-store' : 'public, max-age=300')
  setHeader(event, 'Vary', 'Cookie')
  return {
    path: file.path,
    language: type.language ?? 'plaintext',
    text: new TextDecoder('utf-8', { fatal: false }).decode(bytes),
    truncated: object.size > MAX_PREVIEW_BYTES,
    size: object.size
  }
})
