import { downloadUrl, fileUrl, resolveFiles } from '../../../../utils/resource-files'
import { isPubliclyFetchable, loadFileResource } from '../../../../utils/resource-route'
import { applyPublicFileHeaders } from '../../../../utils/serve-file'

/**
 * Legacy file URL: /api/public/resources/<slug>/download[?file=<n>][&inline=1]
 *
 * Kept because sites already embed it. It redirects to the canonical
 * /f/<slug>/<file> (inline) or /d/<slug> (download) URL, which enforce
 * access themselves.
 */
export default defineEventHandler(async (event) => {
  const { record } = await loadFileResource(event)
  const query = getQuery(event)
  const inline = query.inline === '1'
  const index = query.file !== undefined ? Number(query.file) : undefined
  if (index !== undefined && !Number.isInteger(index)) {
    throw createError({ statusCode: 400, statusMessage: 'Invalid file index' })
  }

  applyPublicFileHeaders(event, isPubliclyFetchable(record))
  setHeader(event, 'Cache-Control', 'public, max-age=3600')

  if (!inline) {
    return sendRedirect(event, downloadUrl(record.slug, index), 301)
  }
  const files = await resolveFiles(event, record)
  const file = files.find(f => f.index === (index ?? 0)) ?? files[0]
  if (!file) throw createError({ statusCode: 404, statusMessage: 'File not found' })
  return sendRedirect(event, fileUrl(record.slug, file), 301)
})
