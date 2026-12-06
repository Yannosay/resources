import type { H3Event } from 'h3'
import { getStorage, readAllBytes } from './storage'

/*
 * Audit log of security-relevant and content-changing actions.
 *
 * Entries are stored in R2, one small object per event, not in KV: the
 * account's free KV plan allows 1,000 writes a day, R2 allows about a
 * million a month. Keys start with an inverted timestamp so a plain prefix
 * listing returns the newest entries first.
 *
 * Writing an entry never fails the request that caused it.
 */

export type AuditAction =
  | 'auth.login'
  | 'auth.password_changed'
  | 'auth.signup'
  | 'resource.created'
  | 'resource.updated'
  | 'resource.deleted'
  | 'resource.files_replaced'
  | 'resource.cover_changed'
  | 'user.updated'
  | 'user.deleted'
  | 'invite.created'
  | 'invite.revoked'
  | 'storage.cleaned'

export interface AuditEntry {
  id: string
  at: string
  action: AuditAction
  actor: string | null
  target: string | null
  ip: string | null
  details: Record<string, unknown>
}

const PREFIX = 'audit/'
const MAX_TS = 9_999_999_999_999

function clientIp(event: H3Event): string | null {
  return getRequestHeader(event, 'cf-connecting-ip') ?? null
}

export function recordAudit(
  event: H3Event,
  action: AuditAction,
  input: { actor: string | null; target?: string | null; details?: Record<string, unknown> }
): void {
  const now = Date.now()
  const id = `${String(MAX_TS - now).padStart(13, '0')}-${crypto.randomUUID().slice(0, 8)}`
  const entry: AuditEntry = {
    id,
    at: new Date(now).toISOString(),
    action,
    actor: input.actor,
    target: input.target ?? null,
    ip: clientIp(event),
    details: input.details ?? {}
  }
  const task = getStorage(event)
    .put(`${PREFIX}${id}.json`, new TextEncoder().encode(JSON.stringify(entry)), 'application/json')
    .catch((error) => { console.error(`[audit] failed to record ${action}`, error) })
  const ctx = event as H3Event & { waitUntil?: (p: Promise<unknown>) => void }
  if (typeof ctx.waitUntil === 'function') ctx.waitUntil(task)
  else void task
}

export async function listAudit(event: H3Event, options: { limit: number; cursor?: string }): Promise<{ entries: AuditEntry[]; cursor?: string }> {
  const storage = getStorage(event)
  const page = await storage.list(PREFIX, { limit: options.limit, cursor: options.cursor })
  const entries = await Promise.all(page.keys.map(async (key) => {
    const object = await storage.get(key)
    if (!object) return null
    try {
      return JSON.parse(new TextDecoder().decode(await readAllBytes(object.body, 64 * 1024))) as AuditEntry
    } catch {
      return null
    }
  }))
  return { entries: entries.filter((e): e is AuditEntry => e !== null), cursor: page.cursor }
}
