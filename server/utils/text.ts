import { SLUG_MAX_LENGTH, SLUG_PATTERN } from '~~/shared/resource'

const HTML_TAG_RE = /<[^>]*>/g
const WHITESPACE_RE = /\s+/g

export function sanitizePlain(value: unknown, maxLength: number): string {
  if (typeof value !== 'string') return ''
  const stripped = value.replace(HTML_TAG_RE, '').replace(WHITESPACE_RE, ' ').trim()
  if (stripped.length === 0) return ''
  return stripped.slice(0, maxLength)
}

export function sanitizeMultiline(value: unknown, maxLength: number): string {
  if (typeof value !== 'string') return ''
  const stripped = value.replace(HTML_TAG_RE, '').trim()
  if (stripped.length === 0) return ''
  return stripped.slice(0, maxLength)
}

/** The slug if it is valid (same rules as the upload form), otherwise ''. */
export function sanitizeSlug(value: unknown): string {
  if (typeof value !== 'string') return ''
  const slug = value.trim().toLowerCase()
  return slug.length <= SLUG_MAX_LENGTH && SLUG_PATTERN.test(slug) ? slug : ''
}
