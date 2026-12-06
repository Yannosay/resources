import type { H3Event } from 'h3'
import type { ResourceCategory, ResourceStatus, ResourceVisibility } from '~~/shared/resource'
import { isResourceCategory, isResourceStatus, normalizeVisibility } from '~~/shared/resource'
import { getKV } from './storage'

export interface ResourceRecord {
  slug: string
  title: string
  description: string
  category: ResourceCategory
  visibility: ResourceVisibility
  status: ResourceStatus
  license: string
  tags: string[]
  attribution: string
  metadata: Record<string, string | number>

  size: number
  fileCount: number
  uploadKind: string

  mimeType: string
  extension: string
  originalFilename: string
  primaryFileKey: string

  coverKey: string | null
  coverMimeType: string | null
  /** Small WebP preview for cards, generated in the uploader's browser. */
  thumbKey: string | null

  assetPrefix: string
  storageKey: string

  ownerUsername: string
  downloads: number
  uploadedAt: string
  updatedAt: string
  publishedAt: string | null
}

const SLUG_RE = /^[a-z0-9-]{1,64}$/

export function normalizeRecord(raw: unknown): ResourceRecord | null {
  if (!raw || typeof raw !== 'object') return null
  const input = raw as Partial<ResourceRecord> & Record<string, unknown>
  if (typeof input.slug !== 'string' || !SLUG_RE.test(input.slug)) return null

  const uploadedAt = typeof input.uploadedAt === 'string' ? input.uploadedAt : new Date(0).toISOString()
  // Unknown status fails closed: a record we cannot interpret is a draft.
  const status: ResourceStatus = isResourceStatus(input.status)
    ? input.status
    : (input.status === undefined ? 'published' : 'draft')
  const publishedAt =
    typeof input.publishedAt === 'string'
      ? input.publishedAt
      : status === 'published' ? uploadedAt : null

  const legacyStorageKey = typeof input.storageKey === 'string' ? input.storageKey : ''
  const assetPrefix = typeof input.assetPrefix === 'string' && input.assetPrefix.length > 0
    ? input.assetPrefix
    : (legacyStorageKey ? '' : `resources/${input.slug}`)

  const primaryFileKey = typeof input.primaryFileKey === 'string' && input.primaryFileKey.length > 0
    ? input.primaryFileKey
    : legacyStorageKey

  const str = (v: unknown, max = 10_000): string => (typeof v === 'string' ? v.slice(0, max) : '')
  const num = (v: unknown): number => (Number.isFinite(Number(v)) ? Math.max(0, Math.floor(Number(v))) : 0)

  return {
    slug: input.slug,
    title: str(input.title, 200),
    description: str(input.description, 2000),
    category: isResourceCategory(input.category) ? input.category : 'other',
    visibility: normalizeVisibility(input.visibility),
    status,
    license: typeof input.license === 'string' ? input.license : 'All Rights Reserved',
    tags: Array.isArray(input.tags) ? input.tags.filter((t): t is string => typeof t === 'string').slice(0, 20) : [],
    attribution: str(input.attribution, 1000),
    metadata: input.metadata && typeof input.metadata === 'object' && !Array.isArray(input.metadata)
      ? (input.metadata as Record<string, string | number>)
      : {},
    size: num(input.size),
    fileCount: Math.max(1, num(input.fileCount) || 1),
    uploadKind: str(input.uploadKind, 32) || 'single-file',
    mimeType: str(input.mimeType, 200) || 'application/octet-stream',
    extension: str(input.extension, 16),
    originalFilename: str(input.originalFilename, 400),
    primaryFileKey,
    coverKey: str(input.coverKey, 600) || null,
    coverMimeType: str(input.coverMimeType, 100) || null,
    thumbKey: str(input.thumbKey, 600) || null,
    assetPrefix,
    storageKey: legacyStorageKey,
    ownerUsername: str(input.ownerUsername, 64),
    downloads: num(input.downloads),
    uploadedAt,
    updatedAt: typeof input.updatedAt === 'string' ? input.updatedAt : uploadedAt,
    publishedAt
  }
}

/*
 * Catalog
 *
 * Listing pages need every record. Reading them one key at a time costs one
 * KV read per resource per page view, so all records are also kept in a
 * single catalog document. Every write goes through putResourceRecord /
 * deleteResourceRecord, which update the catalog. KV has no transactions,
 * so two concurrent writers can drop each other's catalog change; the
 * catalog is therefore rebuilt from the per-resource keys every few hours.
 */
const CATALOG_KEY = 'catalog:resources:v1'
const CATALOG_MAX_AGE_MS = 6 * 60 * 60 * 1000

interface Catalog {
  records: ResourceRecord[]
  builtAt: number
}

function isCatalog(value: unknown): value is Catalog {
  return Boolean(value && typeof value === 'object'
    && Array.isArray((value as Catalog).records)
    && typeof (value as Catalog).builtAt === 'number')
}

async function rebuildCatalog(event: H3Event): Promise<Catalog> {
  const kv = getKV(event)
  const keys = await kv.list('resource:')
  const loaded = await Promise.all(keys.map(key => kv.get<unknown>(key)))
  const records = loaded.map(normalizeRecord).filter((r): r is ResourceRecord => r !== null)
  const catalog = { records, builtAt: Date.now() }
  await kv.set(CATALOG_KEY, catalog)
  return catalog
}

async function readCatalog(event: H3Event): Promise<Catalog> {
  const cached = event.context.resourceCatalog as Catalog | undefined
  if (cached) return cached
  const kv = getKV(event)
  const stored = await kv.get<unknown>(CATALOG_KEY)
  let catalog: Catalog
  if (isCatalog(stored) && Date.now() - stored.builtAt < CATALOG_MAX_AGE_MS) {
    catalog = {
      records: stored.records.map(normalizeRecord).filter((r): r is ResourceRecord => r !== null),
      builtAt: stored.builtAt
    }
  } else {
    try {
      catalog = await rebuildCatalog(event)
    } catch (error) {
      if (!isCatalog(stored)) throw error
      console.error('[catalog] rebuild failed, serving stale catalog', error)
      catalog = { records: stored.records.map(normalizeRecord).filter((r): r is ResourceRecord => r !== null), builtAt: stored.builtAt }
    }
  }
  event.context.resourceCatalog = catalog
  return catalog
}

async function patchCatalog(event: H3Event, slug: string, record: ResourceRecord | null): Promise<void> {
  try {
    const kv = getKV(event)
    const stored = await kv.get<unknown>(CATALOG_KEY)
    if (!isCatalog(stored)) {
      await rebuildCatalog(event)
      return
    }
    const records = stored.records.filter(r => r && (r as ResourceRecord).slug !== slug)
    if (record) records.push(record)
    await kv.set(CATALOG_KEY, { records, builtAt: stored.builtAt })
  } catch (error) {
    console.error(`[catalog] failed to update entry for "${slug}"`, error)
  }
  event.context.resourceCatalog = undefined
}

export async function getResourceRecord(event: H3Event, slug: string): Promise<ResourceRecord | null> {
  if (!SLUG_RE.test(slug)) return null
  const kv = getKV(event)
  return normalizeRecord(await kv.get<unknown>(`resource:${slug}`))
}

export async function putResourceRecord(event: H3Event, record: ResourceRecord): Promise<void> {
  const kv = getKV(event)
  await kv.set(`resource:${record.slug}`, record)
  await patchCatalog(event, record.slug, record)
}

export async function deleteResourceRecord(event: H3Event, slug: string): Promise<void> {
  const kv = getKV(event)
  await kv.delete(`resource:${slug}`)
  await patchCatalog(event, slug, null)
}

export async function listResourceRecords(event: H3Event): Promise<ResourceRecord[]> {
  const catalog = await readCatalog(event)
  return [...catalog.records].sort((a, b) => (a.uploadedAt < b.uploadedAt ? 1 : -1))
}
