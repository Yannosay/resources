import { RESOURCE_CATEGORIES } from '~~/shared/resource'
import { listResourceRecords } from '../utils/resource-store'

/** Public pages only: published resources with public visibility. */
export default defineEventHandler(async (event) => {
  const site = String(useRuntimeConfig(event).public.siteUrl).replace(/\/+$/, '')
  const records = (await listResourceRecords(event))
    .filter(r => r.status === 'published' && r.visibility === 'general')

  const esc = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  const urls = [
    { loc: `${site}/`, lastmod: null as string | null },
    { loc: `${site}/browse`, lastmod: null },
    ...RESOURCE_CATEGORIES.map(c => ({ loc: `${site}/browse/${c}`, lastmod: null })),
    { loc: `${site}/about`, lastmod: null },
    { loc: `${site}/contact`, lastmod: null },
    ...records.map(r => ({ loc: `${site}/resource/${r.slug}`, lastmod: r.updatedAt.slice(0, 10) }))
  ]

  setHeader(event, 'Content-Type', 'application/xml; charset=utf-8')
  setHeader(event, 'Cache-Control', 'public, max-age=3600')
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls
    .map(u => `  <url><loc>${esc(u.loc)}</loc>${u.lastmod ? `<lastmod>${u.lastmod}</lastmod>` : ''}</url>`)
    .join('\n')}\n</urlset>\n`
})
