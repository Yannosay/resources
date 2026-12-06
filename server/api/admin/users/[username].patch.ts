import { isValidRole } from '#shared/user'
import { requireAdminSession } from '../../../utils/auth/session'
import { getUser, putUser } from '../../../utils/auth/users'
import { recordAudit } from '../../../utils/audit'

export default defineEventHandler(async (event) => {
  const session = await requireAdminSession(event)
  const username = String(getRouterParam(event, 'username') ?? '').toLowerCase()
  if (!/^[a-z0-9_-]{3,24}$/.test(username)) {
    throw createError({ statusCode: 400, statusMessage: 'Invalid username' })
  }

  const target = await getUser(event, username)
  if (!target) throw createError({ statusCode: 404, statusMessage: 'User not found' })

  const body = await readBody<{ role?: unknown; disabled?: unknown }>(event)

  if (username === session.username) {
    if (isValidRole(body?.role) && body.role !== target.role) {
      throw createError({ statusCode: 400, statusMessage: 'Cannot change own role' })
    }
    if (body?.disabled === true) {
      throw createError({ statusCode: 400, statusMessage: 'Cannot disable own account' })
    }
  }

  const nextRole = isValidRole(body?.role) ? body.role : target.role
  const nextDisabled = typeof body?.disabled === 'boolean' ? body.disabled : target.disabled

  // Sessions read the live user record, so disabling or demoting takes
  // effect on the next request. Disabling also revokes all sessions, so
  // re-enabling the account does not revive them.
  await putUser(event, {
    ...target,
    role: nextRole,
    disabled: nextDisabled,
    sessionEpoch: nextDisabled && !target.disabled ? (target.sessionEpoch ?? 0) + 1 : target.sessionEpoch,
    updatedAt: new Date().toISOString()
  })

  recordAudit(event, 'user.updated', {
    actor: session.username,
    target: username,
    details: {
      ...(nextRole !== target.role ? { role: [target.role, nextRole] } : {}),
      ...(nextDisabled !== target.disabled ? { disabled: nextDisabled } : {})
    }
  })
  return { ok: true }
})