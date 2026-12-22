import type { PublicResourceDetail } from '~~/shared/resource'
import { getResourceRecord } from '../../../utils/resource-store'
import { getUser } from '../../../utils/auth/users'
import { canFetchFile, canViewPage, getViewer, isOwnerOrAdmin, notFound, setViewerDependentCaching } from '../../../utils/resource-access'
import { coverUrl, downloadUrl, resolveFiles, thumbnailUrl, toPublicFile } from '../../../utils/resource-files'
import { slugParam } from '../../../utils/resource-route'

export default defineEventHandler(async (event): Promise<PublicResourceDetail> => {
  const slug = slugParam(event)
  const record = await getResourceRecord(event, slug)
  if (!record) notFound()

  const viewer = await getViewer(event)
  if (!canViewPage(record, viewer)) notFound()

  const [files, owner] = await Promise.all([
    resolveFiles(event, record),
    record.ownerUsername ? getUser(event, record.ownerUsername) : Promise.resolve(null)
  ])
  const publicFiles = files.map(f => toPublicFile(slug, f))

  setViewerDependentCaching(event, viewer)
  if (record.visibility !== 'general') setHeader(event, 'X-Robots-Tag', 'noindex, nofollow')

  return {
    slug: record.slug,
    title: record.title,
    description: record.description,
    category: record.category,
    visibility: record.visibility,
    status: record.status,
    license: record.license,
    tags: record.tags,
    attribution: record.attribution,
    metadata: record.metadata,
    size: record.size,
    downloads: record.downloads,
    fileCount: publicFiles.length,
    files: publicFiles,
    primaryUrl: publicFiles[0]?.url ?? '',
    downloadUrl: downloadUrl(slug),
    coverUrl: coverUrl(record),
    thumbnailUrl: thumbnailUrl(record),
    ownerUsername: record.ownerUsername,
    ownerDisplayName: owner?.displayName ?? record.ownerUsername,
    ownerHasAvatar: Boolean(owner?.avatarKey),
    uploadedAt: record.uploadedAt,
    updatedAt: record.updatedAt,
    publishedAt: record.publishedAt,
    viewer: {
      canDownload: canFetchFile(record, viewer),
      canEdit: isOwnerOrAdmin(record, viewer),
      isMember: viewer.isMember
    }
  }
})
