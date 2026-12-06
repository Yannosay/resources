import type { PublicResourceSummary } from '~~/shared/resource'
import { isResourceCategory } from '~~/shared/resource'
import { listResourceRecords } from '../../../utils/resource-store'
import { displayNamesFor } from '../../../utils/auth/users'
import { getViewer, isListedFor, setViewerDependentCaching } from '../../../utils/resource-access'
import { thumbnailUrl } from '../../../utils/resource-files'

/**
 * GET /api/public/resources
 *   ?category=<category>   only this category
 *   ?scope=public|team     "team" lists members-only items (members only)
 *   ?owner=<username>      only this owner's resources
 *   ?limit=<1..200>
 */
export default defineEventHandler(async (event): Promise<{ resources: PublicResourceSummary[] }> => {
  const query = getQuery(event)
  const category = isResourceCategory(query.category) ? query.category : null
  const owner = typeof query.owner === 'string' ? query.owner.toLowerCase() : null
  const limitParam = Number(query.limit)
  const limit = Number.isInteger(limitParam) && limitParam > 0 ? Math.min(limitParam, 200) : 200

  const viewer = await getViewer(event)
  const scope = query.scope === 'team' && viewer.isMember ? 'team' : 'public'

  const records = (await listResourceRecords(event)).filter((record) => {
    if (!isListedFor(record, viewer)) return false
    const isPublic = record.visibility === 'general' && record.status === 'published'
    if (scope === 'public' && !isPublic) return false
    if (scope === 'team' && isPublic) return false
    if (category && record.category !== category) return false
    if (owner && record.ownerUsername !== owner) return false
    return true
  }).slice(0, limit)

  const names = await displayNamesFor(event, records.map(r => r.ownerUsername))
  setViewerDependentCaching(event, viewer)

  return {
    resources: records.map(record => ({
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
      ownerDisplayName: names.get(record.ownerUsername) ?? record.ownerUsername,
      uploadedAt: record.uploadedAt,
      publishedAt: record.publishedAt
    }))
  }
})
