import { getStorage } from '../../utils/storage'
import { isPubliclyFetchable, loadFileResource } from '../../utils/resource-route'
import { serveFile } from '../../utils/serve-file'

/** GET /t/<slug>?v=<version> serves the card thumbnail. */
export default defineEventHandler(async (event) => {
  const { record } = await loadFileResource(event)
  if (!record.thumbKey) throw createError({ statusCode: 404, statusMessage: 'No thumbnail' })
  const ext = record.thumbKey.split('.').pop() ?? 'webp'
  const body = await serveFile(event, {
    storage: getStorage(event),
    key: record.thumbKey,
    path: `thumbnail.${ext}`,
    disposition: 'inline',
    publiclyFetchable: isPubliclyFetchable(record),
    noindex: true
  })
  // The URL carries a version, so a matching request can be cached for a long time.
  if (isPubliclyFetchable(record) && getQuery(event).v) {
    setHeader(event, 'Cache-Control', 'public, max-age=31536000, immutable')
  }
  return body
})
