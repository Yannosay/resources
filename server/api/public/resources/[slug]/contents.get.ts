import { fileTypeFor } from '~~/shared/resource'
import { getResourceRecord } from '../../../../utils/resource-store'
import { getStorage } from '../../../../utils/storage'
import { listZipEntries, resolveFiles } from '../../../../utils/resource-files'
import { canFetchFile, getViewer, notFound } from '../../../../utils/resource-access'
import { slugParam } from '../../../../utils/resource-route'

/**
 * GET /api/public/resources/<slug>/contents?file=<n>
 * Entries of a ZIP file, read from its central directory without
 * downloading the archive. Other archive formats report `supported: false`.
 */
export default defineEventHandler(async (event) => {
  const slug = slugParam(event)
  const record = await getResourceRecord(event, slug)
  if (!record) notFound()
  const viewer = await getViewer(event)
  if (!canFetchFile(record, viewer)) notFound()

  const index = Number(getQuery(event).file ?? 0)
  const file = (await resolveFiles(event, record)).find(f => f.index === index)
  if (!file) throw createError({ statusCode: 404, statusMessage: 'File not found' })

  setHeader(event, 'Cache-Control', viewer.isMember ? 'private, no-store' : 'public, max-age=3600')
  setHeader(event, 'Vary', 'Cookie')

  if (fileTypeFor(file.path).mime !== 'application/zip') {
    return { supported: false, entries: [] }
  }
  const entries = await listZipEntries(getStorage(event), file.key)
  return { supported: entries !== null, entries: entries ?? [] }
})
