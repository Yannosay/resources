import { encodePath, resolveFiles } from '../../../utils/resource-files'
import { isPubliclyFetchable, loadFileResource } from '../../../utils/resource-route'
import { applyPublicFileHeaders } from '../../../utils/serve-file'

/** GET /f/<slug> redirects to the resource's primary file. */
export default defineEventHandler(async (event) => {
  const { record } = await loadFileResource(event)
  const [primary] = await resolveFiles(event, record)
  if (!primary) throw createError({ statusCode: 404, statusMessage: 'File not found' })
  applyPublicFileHeaders(event, isPubliclyFetchable(record))
  setHeader(event, 'Cache-Control', 'public, max-age=300')
  return sendRedirect(event, `/f/${record.slug}/${encodePath(primary.path)}`, 302)
})
