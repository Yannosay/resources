import { getStorage } from '../../utils/storage'
import { buildZipStream, readManifest, resolveFiles } from '../../utils/resource-files'
import { isPubliclyFetchable, loadFileResource } from '../../utils/resource-route'
import { applyPublicFileHeaders, contentDisposition, serveFile } from '../../utils/serve-file'
import { countDownload } from '../../utils/download-counter'

/**
 * GET /d/<slug>            download the resource (a ZIP if it has several files)
 * GET /d/<slug>?file=<n>   download one file of a multi-file resource
 */
export default defineEventHandler(async (event) => {
  const { record } = await loadFileResource(event)
  const files = await resolveFiles(event, record)
  if (files.length === 0) throw createError({ statusCode: 404, statusMessage: 'Resource is empty' })

  const storage = getStorage(event)
  const publiclyFetchable = isPubliclyFetchable(record)
  const query = getQuery(event)

  if (query.file !== undefined) {
    const index = Number(query.file)
    const file = Number.isInteger(index) ? files.find(f => f.index === index) : undefined
    if (!file) throw createError({ statusCode: 404, statusMessage: 'File not found' })
    countDownload(event, record.slug)
    return serveFile(event, { storage, key: file.key, path: file.path, disposition: 'attachment', publiclyFetchable, noindex: true })
  }

  if (files.length === 1) {
    countDownload(event, record.slug)
    return serveFile(event, { storage, key: files[0]!.key, path: files[0]!.path, disposition: 'attachment', publiclyFetchable, noindex: true })
  }

  if (event.method !== 'GET' && event.method !== 'HEAD') {
    throw createError({ statusCode: 405, statusMessage: 'Method not allowed' })
  }
  setHeader(event, 'Content-Type', 'application/zip')
  setHeader(event, 'Content-Disposition', contentDisposition('attachment', `${record.slug}.zip`))
  setHeader(event, 'Cache-Control', 'private, no-store')
  setHeader(event, 'X-Content-Type-Options', 'nosniff')
  setHeader(event, 'X-Robots-Tag', 'noindex, nofollow')
  applyPublicFileHeaders(event, publiclyFetchable)
  if (event.method === 'HEAD') return null
  countDownload(event, record.slug)
  const manifest = await readManifest(event, record.slug)
  return buildZipStream(storage, manifest?.files ?? [], record.slug)
})
