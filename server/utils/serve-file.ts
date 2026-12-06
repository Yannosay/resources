import type { H3Event } from 'h3'
import { fileTypeFor } from '~~/shared/resource'
import type { ByteRange, StorageBackend } from './storage'

export interface ServeOptions {
  storage: StorageBackend
  key: string
  /** Original path; decides Content-Type and the download file name. */
  path: string
  disposition: 'inline' | 'attachment'
  /** True when anyone may fetch the bytes (general and intern resources). */
  publiclyFetchable: boolean
  /** Hint search engines not to index (intern and closed resources). */
  noindex: boolean
}

/*
 * Uploaded files are untrusted. They are served from the site's own origin,
 * so a file that a browser renders as a document (SVG, XML, HTML disguised
 * as something else) would otherwise run script with the site's cookies.
 * Every file response therefore gets a sandboxing CSP, nosniff, and a
 * Content-Type taken from our own extension table rather than the uploader.
 */
const FILE_CSP = "default-src 'none'; img-src 'self' data:; media-src 'self'; style-src 'unsafe-inline'; font-src 'self'; frame-ancestors 'self'; sandbox"
// Browser PDF viewers do not work inside a CSP sandbox; PDFs cannot run page script anyway.
const PDF_CSP = "frame-ancestors 'self'"

export function contentDisposition(type: 'inline' | 'attachment', filename: string): string {
  const name = filename.split('/').pop() || 'download'
  const ascii = name.replace(/[^\x20-\x7e]/g, '_').replace(/["\\]/g, '_')
  return `${type}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(name)}`
}

/** Parse a single `bytes=` range. Multi-range requests are served in full. */
export function parseRange(header: string | undefined, size: number): ByteRange | 'unsatisfiable' | null {
  if (!header) return null
  const m = /^bytes=(\d*)-(\d*)$/.exec(header.trim())
  if (!m) return null
  const [, startRaw, endRaw] = m
  if (!startRaw && !endRaw) return null
  if (!startRaw) {
    const suffix = Number(endRaw)
    if (suffix === 0) return 'unsatisfiable'
    return { suffix: Math.min(suffix, size) }
  }
  const start = Number(startRaw)
  if (start >= size) return 'unsatisfiable'
  const end = endRaw ? Math.min(Number(endRaw), size - 1) : size - 1
  if (end < start) return 'unsatisfiable'
  return { offset: start, length: end - start + 1 }
}

export function applyPublicFileHeaders(event: H3Event, publiclyFetchable: boolean): void {
  if (publiclyFetchable) {
    // Company sites fetch and embed these files from other origins.
    setHeader(event, 'Access-Control-Allow-Origin', '*')
    setHeader(event, 'Cross-Origin-Resource-Policy', 'cross-origin')
  } else {
    setHeader(event, 'Cross-Origin-Resource-Policy', 'same-origin')
  }
}

export async function serveFile(event: H3Event, options: ServeOptions): Promise<ReadableStream<Uint8Array> | null> {
  const method = event.method
  if (method !== 'GET' && method !== 'HEAD') {
    setHeader(event, 'Allow', 'GET, HEAD')
    throw createError({ statusCode: 405, statusMessage: 'Method not allowed' })
  }

  const head = await options.storage.head(options.key)
  if (!head) throw createError({ statusCode: 404, statusMessage: 'File not found' })

  const type = fileTypeFor(options.path)
  setHeader(event, 'Content-Type', type.mime)
  setHeader(event, 'X-Content-Type-Options', 'nosniff')
  setHeader(event, 'Content-Security-Policy', type.kind === 'pdf' ? PDF_CSP : FILE_CSP)
  setHeader(event, 'X-Frame-Options', 'SAMEORIGIN')
  setHeader(event, 'Accept-Ranges', 'bytes')
  setHeader(event, 'ETag', head.etag)
  setHeader(event, 'Content-Disposition', contentDisposition(options.disposition, options.path))
  setHeader(event, 'Cache-Control', options.publiclyFetchable
    ? 'public, max-age=300, stale-while-revalidate=86400'
    : 'private, no-cache')
  applyPublicFileHeaders(event, options.publiclyFetchable)
  if (options.noindex) setHeader(event, 'X-Robots-Tag', 'noindex, nofollow')

  const ifNoneMatch = getRequestHeader(event, 'if-none-match')
  if (ifNoneMatch && ifNoneMatch.split(',').map(s => s.trim()).includes(head.etag)) {
    setResponseStatus(event, 304)
    return null
  }

  const ifRange = getRequestHeader(event, 'if-range')
  const rangeHeader = ifRange && ifRange !== head.etag ? undefined : getRequestHeader(event, 'range')
  const range = parseRange(rangeHeader, head.size)
  if (range === 'unsatisfiable') {
    setHeader(event, 'Content-Range', `bytes */${head.size}`)
    throw createError({ statusCode: 416, statusMessage: 'Range not satisfiable' })
  }

  if (method === 'HEAD') {
    setHeader(event, 'Content-Length', head.size)
    return null
  }

  const object = await options.storage.get(options.key, range ? { range } : undefined)
  if (!object) throw createError({ statusCode: 404, statusMessage: 'File not found' })

  if (object.range) {
    const { offset, length } = object.range
    setResponseStatus(event, 206)
    setHeader(event, 'Content-Range', `bytes ${offset}-${offset + length - 1}/${object.size}`)
    setHeader(event, 'Content-Length', length)
  } else {
    setHeader(event, 'Content-Length', object.size)
  }
  return object.body
}
