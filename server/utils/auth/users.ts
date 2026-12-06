import type { H3Event } from 'h3'
import type { UserRole, UserLink, PublicUser, SessionUser } from '~~/shared/user'
import { normalizeDisplayName } from '~~/shared/user'
import { getKV } from '../storage'

export interface UserRecord {
  username: string
  displayName: string
  bio: string
  links: UserLink[]
  role: UserRole
  passwordHash: string
  avatarKey: string | null
  avatarMimeType: string | null
  bannerKey: string | null
  bannerMimeType: string | null
  createdAt: string
  updatedAt: string
  lastLoginAt: string | null
  disabled: boolean
  createdViaInvite: string | null
  /** Incremented to revoke every existing session (password change, admin action). */
  sessionEpoch?: number
}

export async function getUser(event: H3Event, username: string): Promise<UserRecord | null> {
  if (!/^[a-z0-9_-]{1,32}$/.test(username)) return null
  const cache = (event.context.userCache ??= new Map<string, UserRecord | null>()) as Map<string, UserRecord | null>
  if (cache.has(username)) return cache.get(username) ?? null
  const record = await getKV(event).get<UserRecord>(`user:${username}`)
  cache.set(username, record)
  return record
}

/** Display names for a set of usernames, reading only the users needed. */
export async function displayNamesFor(event: H3Event, usernames: Iterable<string>): Promise<Map<string, string>> {
  const unique = [...new Set(usernames)].filter(Boolean)
  const users = await Promise.all(unique.map(u => getUser(event, u)))
  const map = new Map<string, string>()
  unique.forEach((u, i) => map.set(u, users[i]?.displayName ?? u))
  return map
}

export async function putUser(event: H3Event, record: UserRecord): Promise<void> {
  const kv = getKV(event)
  await kv.set(`user:${record.username}`, record)
  ;(event.context.userCache as Map<string, UserRecord | null> | undefined)?.set(record.username, record)
}

export async function deleteUser(event: H3Event, username: string): Promise<void> {
  const kv = getKV(event)
  await kv.delete(`user:${username}`)
  ;(event.context.userCache as Map<string, UserRecord | null> | undefined)?.set(username, null)
}

export async function listUsers(event: H3Event): Promise<UserRecord[]> {
  const kv = getKV(event)
  const keys = await kv.list('user:')
  const loaded = await Promise.all(keys.map(key => kv.get<UserRecord>(key)))
  const users = loaded.filter((u): u is UserRecord => u !== null)
  users.sort((a, b) => (a.createdAt > b.createdAt ? -1 : 1))
  return users
}

export async function countUsers(event: H3Event): Promise<number> {
  const kv = getKV(event)
  const keys = await kv.list('user:')
  return keys.length
}

export async function isDisplayNameTaken(
  event: H3Event,
  displayName: string,
  excludeUsername: string
): Promise<boolean> {
  const normalized = normalizeDisplayName(displayName)
  if (!normalized) return false
  const users = await listUsers(event)
  for (const user of users) {
    if (user.username === excludeUsername) continue
    if (normalizeDisplayName(user.displayName) === normalized) return true
  }
  return false
}

export function toPublicUser(record: UserRecord): PublicUser {
  return {
    username: record.username,
    displayName: record.displayName,
    bio: record.bio,
    links: record.links,
    avatarUrl: record.avatarKey ? `/api/public/users/${record.username}/avatar` : null,
    bannerUrl: record.bannerKey ? `/api/public/users/${record.username}/banner` : null,
    createdAt: record.createdAt
  }
}

export function toSessionUser(record: UserRecord): SessionUser {
  return {
    username: record.username,
    displayName: record.displayName,
    role: record.role,
    avatarUrl: record.avatarKey ? `/api/public/users/${record.username}/avatar` : null
  }
}