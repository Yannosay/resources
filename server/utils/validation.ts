import type { ResourceCategory, ResourceVisibility, ResourceStatus } from '~~/shared/resource'
import {
  CATEGORY_DEFS,
  RESOURCE_LICENSES,
  RESOURCE_STATUSES,
  RESOURCE_VISIBILITIES,
  metadataFieldProblem,
  validateResourceDraft
} from '~~/shared/resource'

const HTML_TAG_RE = /<[^>]*>/g

export function validateVisibility(value: unknown): ResourceVisibility {
  if (typeof value !== 'string' || !(RESOURCE_VISIBILITIES as readonly string[]).includes(value)) {
    throw createError({ statusCode: 422, statusMessage: 'Invalid visibility' })
  }
  return value as ResourceVisibility
}

export function validateStatus(value: unknown): ResourceStatus {
  if (typeof value !== 'string' || !(RESOURCE_STATUSES as readonly string[]).includes(value)) {
    throw createError({ statusCode: 422, statusMessage: 'Invalid status' })
  }
  return value as ResourceStatus
}

export function validateLicense(value: unknown): string {
  if (typeof value !== 'string' || !(RESOURCE_LICENSES as readonly string[]).includes(value)) {
    throw createError({ statusCode: 422, statusMessage: 'Invalid license' })
  }
  return value
}

/**
 * Normalise metadata for storage: keep only the category's fields, drop
 * values that fail the shared rules (callers reject those first with
 * assertValidDraft), strip markup and store numbers as numbers.
 */
export function validateMetadata(category: ResourceCategory, raw: unknown): Record<string, string | number> {
  const input = raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {}
  const out: Record<string, string | number> = {}
  for (const field of CATEGORY_DEFS[category].fields) {
    const value = input[field.key]
    if (value === undefined || value === null || String(value).trim() === '') continue
    if (metadataFieldProblem(field, value)) continue
    const kind = field.kind ?? field.type ?? 'text'
    out[field.key] = kind === 'number'
      ? Number(value)
      : String(value).replace(HTML_TAG_RE, '').trim().slice(0, field.maxLength ?? 500)
  }
  return out
}

/** Throw a 422 carrying per-field messages when a resource draft is invalid. */
export function assertValidDraft(category: ResourceCategory, draft: Parameters<typeof validateResourceDraft>[1]): void {
  const fields = validateResourceDraft(category, draft)
  const count = Object.keys(fields).length
  if (count > 0) {
    throw createError({
      statusCode: 422,
      statusMessage: count === 1 ? Object.values(fields)[0]! : `${count} fields need attention`,
      data: { fields }
    })
  }
}
