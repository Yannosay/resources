import type { H3Event } from 'h3'
import { getResourceRecord, putResourceRecord } from './resource-store'

/*
 * Each counted download rewrites the resource record and the catalog in KV.
 * The free plan allows 1,000 KV writes a day for the whole account, so
 * increments are batched per isolate and flushed at most once a minute per
 * resource. Increments still pending when an isolate is evicted are lost;
 * the counter is a popularity signal, not an audit log.
 */
const FLUSH_INTERVAL_MS = 60_000
const pending = new Map<string, number>()
const lastFlush = new Map<string, number>()

export function countDownload(event: H3Event, slug: string): void {
  if (event.method !== 'GET') return
  // Resumed or partial downloads (Range not starting at 0) are not new downloads.
  const range = getRequestHeader(event, 'range')
  if (range && !/^bytes=0-/.test(range.trim())) return

  pending.set(slug, (pending.get(slug) ?? 0) + 1)
  const now = Date.now()
  if (now - (lastFlush.get(slug) ?? 0) < FLUSH_INTERVAL_MS) return

  lastFlush.set(slug, now)
  const increment = pending.get(slug) ?? 0
  pending.delete(slug)

  const task = (async () => {
    const record = await getResourceRecord(event, slug)
    if (!record) return
    await putResourceRecord(event, { ...record, downloads: record.downloads + increment })
  })().catch((error) => {
    console.error(`[downloads] failed to record ${increment} download(s) for "${slug}"`, error)
  })

  const ctx = event as H3Event & { waitUntil?: (p: Promise<unknown>) => void }
  if (typeof ctx.waitUntil === 'function') ctx.waitUntil(task)
}
