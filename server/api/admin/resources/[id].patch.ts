import { getResourceRecord, putResourceRecord } from '../../../utils/resource-store'
import { requireSession } from '../../../utils/auth/session'
import { sanitizePlain, sanitizeMultiline } from '../../../utils/text'
import {
  validateVisibility,
  validateStatus,
  validateLicense,
  validateMetadata,
  assertValidDraft
} from '../../../utils/validation'
import { parseTags } from '~~/shared/resource'
import { recordAudit } from '../../../utils/audit'

export default defineEventHandler(async (event) => {
  const session = await requireSession(event)

  const raw = getRouterParam(event, 'id')
  const slug = String(raw ?? '').toLowerCase()
  if (!/^[a-z0-9-]{1,64}$/.test(slug)) {
    throw createError({ statusCode: 400, statusMessage: 'Invalid slug' })
  }

  const existing = await getResourceRecord(event, slug)
  if (!existing) throw createError({ statusCode: 404, statusMessage: 'Resource not found' })

  const isOwner = existing.ownerUsername && existing.ownerUsername === session.username
  const isAdmin = session.role === 'admin'
  if (!isOwner && !isAdmin) {
    throw createError({ statusCode: 403, statusMessage: 'You can only edit your own resources' })
  }

  const body = await readBody<Record<string, unknown>>(event)
  if (!body || typeof body !== 'object') {
    throw createError({ statusCode: 422, statusMessage: 'Invalid body' })
  }

  const merged = {
    title: body.title ?? existing.title,
    description: body.description ?? existing.description,
    visibility: body.visibility ?? existing.visibility,
    status: body.status ?? existing.status,
    license: body.license ?? existing.license,
    tags: body.tags ?? existing.tags,
    attribution: body.attribution ?? existing.attribution,
    metadata: body.metadata ?? existing.metadata
  }
  assertValidDraft(existing.category, merged)

  const title = sanitizePlain(merged.title, 200)
  if (!title) throw createError({ statusCode: 422, statusMessage: 'Title is required' })

  const description = sanitizeMultiline(body.description ?? existing.description, 2000)
  const attribution = sanitizeMultiline(body.attribution ?? existing.attribution, 1000)
  const visibility = validateVisibility(body.visibility ?? existing.visibility)
  const status = validateStatus(body.status ?? existing.status)
  const license = validateLicense(body.license ?? existing.license)
  const tags = parseTags(merged.tags)
  const metadata = validateMetadata(existing.category, body.metadata ?? existing.metadata)

  const now = new Date().toISOString()
  const publishedAt =
    status === 'published'
      ? existing.publishedAt ?? now
      : status === 'draft'
        ? null
        : existing.publishedAt

  const updated = {
    ...existing,
    title,
    description,
    attribution,
    visibility,
    status,
    license,
    tags,
    metadata,
    updatedAt: now,
    publishedAt
  }

  await putResourceRecord(event, updated)

  const changed = (['title', 'description', 'attribution', 'visibility', 'status', 'license'] as const)
    .filter(k => existing[k] !== updated[k])
  if (JSON.stringify(existing.tags) !== JSON.stringify(updated.tags)) changed.push('tags' as never)
  if (JSON.stringify(existing.metadata) !== JSON.stringify(updated.metadata)) changed.push('metadata' as never)
  recordAudit(event, 'resource.updated', {
    actor: session.username,
    target: slug,
    details: {
      changed,
      ...(existing.visibility !== updated.visibility ? { visibility: [existing.visibility, updated.visibility] } : {}),
      ...(existing.status !== updated.status ? { status: [existing.status, updated.status] } : {})
    }
  })

  return { ok: true }
})