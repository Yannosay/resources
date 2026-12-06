import type { H3Event } from 'h3'
import { requireSession, type SessionRecord } from './auth/session'
import { getResourceRecord, type ResourceRecord } from './resource-store'

/** Load a resource for modification by its owner or an admin. */
export async function requireEditableResource(event: H3Event): Promise<{ session: SessionRecord; record: ResourceRecord }> {
  const session = await requireSession(event)
  const slug = String(getRouterParam(event, 'id') ?? '').toLowerCase()
  if (!/^[a-z0-9-]{1,64}$/.test(slug)) throw createError({ statusCode: 400, statusMessage: 'Invalid slug' })
  const record = await getResourceRecord(event, slug)
  if (!record) throw createError({ statusCode: 404, statusMessage: 'Resource not found' })
  if (session.role !== 'admin' && record.ownerUsername !== session.username) {
    throw createError({ statusCode: 403, statusMessage: 'You can only change your own resources' })
  }
  return { session, record }
}
