import { requireSession } from '../../../../utils/auth/session'
import { deleteUploadSession, discardUploadedObjects, loadUploadSession } from '../../../../utils/upload-session'

/** DELETE /api/admin/uploads/<id> cancels an upload and removes what it wrote. */
export default defineEventHandler(async (event) => {
  const session = await requireSession(event)
  const upload = await loadUploadSession(event, String(getRouterParam(event, 'id')), session.username)
  await discardUploadedObjects(event, upload)
  await deleteUploadSession(event, upload.id)
  return { ok: true }
})
