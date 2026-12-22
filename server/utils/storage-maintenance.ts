import type { H3Event } from 'h3'
import { getStorage, type ListedObject } from './storage'
import { listResourceRecords } from './resource-store'
import { manifestKeyFor, readManifest } from './resource-files'

/** Objects younger than this may belong to an upload still in progress. */
const MIN_AGE_MS = 24 * 60 * 60 * 1000
const MAX_SCAN = 50_000

export interface StorageReport {
  scanned: number
  orphans: ListedObject[]
  orphanBytes: number
  truncated: boolean
}

/**
 * Find objects under resources/ that no resource references: leftovers of
 * abandoned uploads or of interrupted replacements. Avatars, banners and the
 * audit log live under other prefixes and are never touched.
 */
export async function findOrphans(event: H3Event): Promise<StorageReport> {
  const storage = getStorage(event)
  const records = await listResourceRecords(event)

  const referenced = new Set<string>()
  await Promise.all(records.map(async (r) => {
    for (const key of [r.coverKey, r.thumbKey, r.storageKey, r.primaryFileKey, manifestKeyFor(r.slug)]) {
      if (key) referenced.add(key)
    }
    const manifest = await readManifest(event, r.slug)
    for (const f of manifest?.files ?? []) referenced.add(f.key)
    if (manifest?.coverKey) referenced.add(manifest.coverKey)
  }))

  const now = Date.now()
  const orphans: ListedObject[] = []
  let scanned = 0
  let cursor: string | undefined
  do {
    const page = await storage.list('resources/', { limit: 1000, cursor })
    for (const object of page.objects) {
      scanned += 1
      if (!referenced.has(object.key) && now - object.uploaded > MIN_AGE_MS) orphans.push(object)
    }
    cursor = page.cursor
  } while (cursor && scanned < MAX_SCAN)

  return {
    scanned,
    orphans,
    orphanBytes: orphans.reduce((sum, o) => sum + o.size, 0),
    truncated: Boolean(cursor)
  }
}
