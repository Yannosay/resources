import { getUser, toPublicUser } from '../../../utils/auth/users'
import { listResourceRecords } from '../../../utils/resource-store'
import { getViewer, isListedFor, setViewerDependentCaching } from '../../../utils/resource-access'
import { thumbnailUrl } from '../../../utils/resource-files'

export default defineEventHandler(async (event) => {
  const username = String(getRouterParam(event, 'username') ?? '').toLowerCase()
  if (!/^[a-z0-9_-]{3,24}$/.test(username)) {
    throw createError({ statusCode: 404, statusMessage: 'User not found' })
  }

  const user = await getUser(event, username)
  if (!user || user.disabled) {
    throw createError({ statusCode: 404, statusMessage: 'User not found' })
  }

  const viewer = await getViewer(event)
  const isOwnProfile = viewer.username === username

  const visible = (await listResourceRecords(event))
    .filter(record => record.ownerUsername === username && isListedFor(record, viewer))

  setViewerDependentCaching(event, viewer)

  return {
    ...toPublicUser(user),
    isOwnProfile,
    resources: visible.map(record => ({
      slug: record.slug,
      title: record.title,
      description: record.description,
      category: record.category,
      visibility: record.visibility,
      status: record.status,
      size: record.size,
      downloads: record.downloads,
      fileCount: record.fileCount,
      tags: record.tags,
      thumbnailUrl: thumbnailUrl(record),
      ownerUsername: record.ownerUsername,
      ownerDisplayName: user.displayName,
      uploadedAt: record.uploadedAt,
      publishedAt: record.publishedAt
    }))
  }
})
