import type { H3Event } from 'h3'
import type { ResourceRecord } from './resource-store'
import { readSession, type SessionRecord } from './auth/session'

/*
 * Access policy for resources. Every endpoint that exposes a resource, its
 * metadata or its bytes goes through these functions.
 *
 *                     page + metadata       file bytes (/f, /d)
 *   general/published everyone              everyone
 *   intern/published  team members          everyone (direct URL, for
 *                                           company sites that embed it)
 *   closed            owner, admins         owner, admins
 *   draft / archived  owner, admins         owner, admins
 *
 * Denials are reported as 404 so the existence of a resource is not leaked.
 */

export interface Viewer {
  session: SessionRecord | null
  isMember: boolean
  isAdmin: boolean
  username: string | null
}

export async function getViewer(event: H3Event): Promise<Viewer> {
  const session = await readSession(event)
  return {
    session,
    isMember: session !== null,
    isAdmin: session?.role === 'admin',
    username: session?.username ?? null
  }
}

export function isOwnerOrAdmin(record: ResourceRecord, viewer: Viewer): boolean {
  if (viewer.isAdmin) return true
  return Boolean(viewer.username && record.ownerUsername && record.ownerUsername === viewer.username)
}

export function canViewPage(record: ResourceRecord, viewer: Viewer): boolean {
  if (isOwnerOrAdmin(record, viewer)) return true
  if (record.status !== 'published') return false
  if (record.visibility === 'general') return true
  if (record.visibility === 'intern') return viewer.isMember
  return false
}

export function canFetchFile(record: ResourceRecord, viewer: Viewer): boolean {
  if (isOwnerOrAdmin(record, viewer)) return true
  if (record.status !== 'published') return false
  return record.visibility === 'general' || record.visibility === 'intern'
}

/** Whether the resource appears in listings (browse, home, profiles). */
export function isListedFor(record: ResourceRecord, viewer: Viewer): boolean {
  if (record.status === 'published' && record.visibility === 'general') return true
  if (!viewer.isMember) return false
  if (isOwnerOrAdmin(record, viewer)) return true
  return record.status === 'published' && record.visibility === 'intern'
}

export function notFound(): never {
  throw createError({ statusCode: 404, statusMessage: 'Resource not found' })
}

/** Responses whose content depends on who is asking must not be shared by caches. */
export function setViewerDependentCaching(event: H3Event, viewer: Viewer, publicMaxAge = 60): void {
  if (viewer.isMember) {
    setHeader(event, 'Cache-Control', 'private, no-store')
  } else {
    setHeader(event, 'Cache-Control', `public, max-age=${publicMaxAge}`)
  }
  setHeader(event, 'Vary', 'Cookie')
}
