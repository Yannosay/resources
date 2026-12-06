import { getStorage } from '../../../utils/storage'
import { findFileByPath, resolveFiles } from '../../../utils/resource-files'
import { isPubliclyFetchable, loadFileResource } from '../../../utils/resource-route'
import { serveFile } from '../../../utils/serve-file'

/**
 * GET /f/<slug>/<path>
 *
 * Canonical, stable URL of one file of a resource, served inline. This is
 * the URL to embed in other sites (img src, fetch(), CSS url()).
 */
export default defineEventHandler(async (event) => {
  const { record } = await loadFileResource(event)
  let requested: string
  try {
    requested = decodeURIComponent(String(getRouterParam(event, 'path') ?? ''))
  } catch {
    throw createError({ statusCode: 400, statusMessage: 'Malformed path' })
  }
  const files = await resolveFiles(event, record)
  const file = findFileByPath(files, requested)
  if (!file) throw createError({ statusCode: 404, statusMessage: 'File not found' })

  return serveFile(event, {
    storage: getStorage(event),
    key: file.key,
    path: file.path,
    disposition: 'inline',
    publiclyFetchable: isPubliclyFetchable(record),
    noindex: record.visibility !== 'general'
  })
})
