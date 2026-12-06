import { getStorage } from '../../utils/storage'
import { isPubliclyFetchable, loadFileResource } from '../../utils/resource-route'
import { serveFile } from '../../utils/serve-file'

/** GET /c/<slug> serves the resource's cover / poster image. */
export default defineEventHandler(async (event) => {
  const { record } = await loadFileResource(event)
  if (!record.coverKey) throw createError({ statusCode: 404, statusMessage: 'No cover' })
  const ext = record.coverKey.split('.').pop() ?? 'png'
  return serveFile(event, {
    storage: getStorage(event),
    key: record.coverKey,
    path: `cover.${ext}`,
    disposition: 'inline',
    publiclyFetchable: isPubliclyFetchable(record),
    noindex: record.visibility !== 'general'
  })
})
