import type { H3Event } from 'h3'
import type { UserRole } from '~~/shared/user'
import { getKV } from '../storage'
import { getUser, type UserRecord } from './users'

export const SESSION_TTL_DEFAULT_SECONDS = 60 * 60 * 8
export const SESSION_TTL_REMEMBER_SECONDS = 60 * 60 * 24 * 30
const SESSION_PREFIX = 'yr_s_'

/*
 * `__Host-` cookies must be Secure, have Path=/ and no Domain, so the browser
 * refuses to accept them from a subdomain or over plain HTTP. Local
 * development runs on http://localhost, where Secure cookies are not set,
 * so it uses an unprefixed name.
 */
const SESSION_COOKIE = import.meta.dev ? 'yr_session' : '__Host-yr_session'

interface StoredSession {
  username: string
  createdAt: string
  lastSeenAt: string
  userAgent: string
  rememberMe: boolean
  /** Must equal the user's sessionEpoch; bumping the epoch revokes all sessions. */
  epoch?: number
  /** Binds the session to this account, not to a later account reusing the username. */
  userCreatedAt?: string
}

/** A validated session. Role and display data come from the live user record. */
export interface SessionRecord {
  username: string
  role: UserRole
  rememberMe: boolean
  user: UserRecord
}

function generateToken(): string {
  const bytes = new Uint8Array(32)
  crypto.getRandomValues(bytes)
  let binary = ''
  for (let i = 0; i < bytes.length; i += 1) binary += String.fromCharCode(bytes[i]!)
  return SESSION_PREFIX + btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

async function hashToken(token: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token))
  return Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0')).join('')
}

export interface CreateSessionOptions {
  rememberMe?: boolean
}

export async function createSession(
  event: H3Event,
  user: Pick<UserRecord, 'username' | 'sessionEpoch' | 'createdAt'>,
  options: CreateSessionOptions = {}
): Promise<void> {
  const kv = getKV(event)
  const token = generateToken()
  const hash = await hashToken(token)
  const now = new Date().toISOString()
  const rememberMe = options.rememberMe === true
  const ttl = rememberMe ? SESSION_TTL_REMEMBER_SECONDS : SESSION_TTL_DEFAULT_SECONDS

  const record: StoredSession = {
    username: user.username,
    createdAt: now,
    lastSeenAt: now,
    userAgent: (getRequestHeader(event, 'user-agent') ?? '').slice(0, 200),
    rememberMe,
    epoch: user.sessionEpoch ?? 0,
    userCreatedAt: user.createdAt
  }

  await kv.set(`session:${hash}`, record, { ttl })

  setCookie(event, SESSION_COOKIE, token, {
    httpOnly: true,
    secure: !import.meta.dev,
    sameSite: 'lax',
    path: '/',
    maxAge: ttl
  })
  event.context.session = undefined
}

/**
 * Resolve the request's session, or null. The result is memoised on the
 * event so the auth middleware and the handler share one KV round trip.
 */
export async function readSession(event: H3Event): Promise<SessionRecord | null> {
  if (event.context.session !== undefined) return event.context.session as SessionRecord | null
  const resolved = await resolveSession(event)
  event.context.session = resolved
  return resolved
}

async function resolveSession(event: H3Event): Promise<SessionRecord | null> {
  const token = getCookie(event, SESSION_COOKIE)
  if (!token || !token.startsWith(SESSION_PREFIX) || token.length > 128) return null
  const kv = getKV(event)
  const stored = await kv.get<StoredSession>(`session:${await hashToken(token)}`)
  if (!stored || typeof stored.username !== 'string') return null

  const user = await getUser(event, stored.username)
  if (!user || user.disabled) return null
  if ((stored.epoch ?? 0) !== (user.sessionEpoch ?? 0)) return null
  if (stored.userCreatedAt !== undefined && stored.userCreatedAt !== user.createdAt) return null

  return { username: user.username, role: user.role, rememberMe: stored.rememberMe === true, user }
}

export async function destroySession(event: H3Event): Promise<void> {
  const token = getCookie(event, SESSION_COOKIE)
  if (token && token.startsWith(SESSION_PREFIX)) {
    await getKV(event).delete(`session:${await hashToken(token)}`)
  }
  deleteCookie(event, SESSION_COOKIE, { path: '/', secure: !import.meta.dev, httpOnly: true, sameSite: 'lax' })
  event.context.session = null
}

export async function requireSession(event: H3Event): Promise<SessionRecord> {
  const session = await readSession(event)
  if (!session) throw createError({ statusCode: 401, statusMessage: 'Authentication required' })
  return session
}

export async function requireAdminSession(event: H3Event): Promise<SessionRecord> {
  const session = await requireSession(event)
  if (session.role !== 'admin') {
    throw createError({ statusCode: 403, statusMessage: 'Admin role required' })
  }
  return session
}
