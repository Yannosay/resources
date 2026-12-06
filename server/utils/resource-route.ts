import type { H3Event } from 'h3'
import { getResourceRecord, type ResourceRecord } from './resource-store'
import { canFetchFile, getViewer, notFound, type Viewer } from './resource-access'

const SLUG_RE = /^[a-z0-9-]{1,64}$/

export function slugParam(event: H3Event): string {
  const slug = String(getRouterParam(event, 'slug') ?? '').toLowerCase()
  if (!SLUG_RE.test(slug)) notFound()
  return slug
}

/** Load a resource whose bytes are being requested, enforcing file access. */
export async function loadFileResource(event: H3Event): Promise<{ record: ResourceRecord; viewer: Viewer }> {
  const slug = slugParam(event)
  const record = await getResourceRecord(event, slug)
  if (!record) notFound()
  const viewer = await getViewer(event)
  if (!canFetchFile(record, viewer)) notFound()
  return { record, viewer }
}

export function isPubliclyFetchable(record: ResourceRecord): boolean {
  return record.status === 'published' && (record.visibility === 'general' || record.visibility === 'intern')
}
