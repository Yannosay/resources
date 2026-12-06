import type { H3Event } from 'h3'
import type { PublicResourceFile } from '~~/shared/resource'
import { fileKindFor, fileTypeFor } from '~~/shared/resource'
import { getStorage, readAllBytes, type StorageBackend } from './storage'
import type { ResourceRecord } from './resource-store'

export type UploadKind = 'single-file' | 'multi-file' | 'folder' | 'folder-or-file'

export interface ManifestFile {
  index: number
  key: string
  originalPath: string
  size: number
  mimeType: string
  extension: string
}

export interface ResourceManifest {
  version: 1
  slug: string
  uploadKind: UploadKind
  primaryIndex: number
  coverKey: string | null
  coverMimeType: string | null
  files: ManifestFile[]
  totalSize: number
  createdAt: string
}

export const MANIFEST_FILENAME = 'manifest.json'

export function assetPrefixFor(slug: string): string {
  return `resources/${slug}`
}

export function manifestKeyFor(slug: string): string {
  return `${assetPrefixFor(slug)}/${MANIFEST_FILENAME}`
}

export function sanitizeSegment(name: string): string {
  const base = name.split(/[\\/]/).pop() ?? name
  const cleaned = base.replace(/[^A-Za-z0-9._-]/g, '_').replace(/^\.+/, '')
  return (cleaned.slice(0, 180) || 'file')
}

export function sanitizeRelativePath(input: string): string {
  const parts = input
    .split(/[\\/]/)
    .filter(s => s.length > 0 && s !== '.' && s !== '..')
    .map(s => s.replace(/[<>:"|?*\u0000-\u001f]/g, '_').slice(0, 120))
  return (parts.join('/').slice(0, 400) || 'file')
}

export function fileKeyFor(slug: string, index: number, originalPath: string): string {
  const name = sanitizeSegment(originalPath)
  return `${assetPrefixFor(slug)}/files/${index}-${name}`
}

export function coverKeyFor(slug: string, originalName: string): string {
  const name = sanitizeSegment(originalName)
  return `${assetPrefixFor(slug)}/cover/${name}`
}

export function extensionOf(name: string): string {
  const m = /\.([A-Za-z0-9]{1,12})$/.exec(name)
  return m && m[1] ? m[1].toLowerCase() : ''
}

export function shouldDeflate(mimeType: string): boolean {
  const m = mimeType.toLowerCase()
  if (m.startsWith('text/')) return true
  if (m.startsWith('application/json')) return true
  if (m.startsWith('application/javascript')) return true
  if (m.startsWith('application/xml')) return true
  if (m === 'application/toml') return true
  if (m === 'application/x-yaml') return true
  if (m.startsWith('image/svg')) return true
  return false
}

export async function readManifest(event: H3Event, slug: string): Promise<ResourceManifest | null> {
  const memo = (event.context.manifests ??= new Map<string, ResourceManifest | null>()) as Map<string, ResourceManifest | null>
  if (memo.has(slug)) return memo.get(slug) ?? null
  const object = await getStorage(event).get(manifestKeyFor(slug))
  let manifest: ResourceManifest | null = null
  if (object) {
    try {
      const parsed = JSON.parse(new TextDecoder('utf-8').decode(await readAllBytes(object.body, 4 * 1024 * 1024))) as ResourceManifest
      if (parsed.version === 1 && Array.isArray(parsed.files)) manifest = parsed
    } catch {
      manifest = null
    }
  }
  memo.set(slug, manifest)
  return manifest
}

export async function writeManifest(event: H3Event, manifest: ResourceManifest): Promise<void> {
  const storage = getStorage(event)
  const bytes = new TextEncoder().encode(JSON.stringify(manifest))
  await storage.put(manifestKeyFor(manifest.slug), bytes, 'application/json')
  ;(event.context.manifests as Map<string, ResourceManifest | null> | undefined)?.set(manifest.slug, manifest)
}

export async function deleteResourceAssets(event: H3Event, slug: string, record?: { storageKey?: string }): Promise<void> {
  const storage = getStorage(event)
  const manifest = await readManifest(event, slug)
  if (manifest) {
    if (manifest.coverKey) {
      try { await storage.delete(manifest.coverKey) } catch { void 0 }
    }
    for (const f of manifest.files) {
      try { await storage.delete(f.key) } catch { void 0 }
    }
    try { await storage.delete(manifestKeyFor(slug)) } catch { void 0 }
  }
  if (record?.storageKey) {
    try { await storage.delete(record.storageKey) } catch { void 0 }
  }
}

export function buildZipStream(
  storage: StorageBackend,
  files: ManifestFile[],
  slug: string
): ReadableStream<Uint8Array> {
  return new ReadableStream<Uint8Array>({
    async start(controller) {
      const { Zip, ZipDeflate, ZipPassThrough } = await import('fflate')
      const zip = new Zip((err, chunk, final) => {
        if (err) {
          controller.error(err)
          return
        }
        if (chunk) controller.enqueue(chunk)
        if (final) controller.close()
      })
      try {
        for (const f of files) {
          const object = await storage.get(f.key)
          if (!object) continue
          const entryName = f.originalPath || `${slug}-${f.index}`
          const entry = shouldDeflate(f.mimeType)
            ? new ZipDeflate(entryName, { level: 6 })
            : new ZipPassThrough(entryName)
          zip.add(entry)
          const reader = object.body.getReader()
          while (true) {
            const { done, value } = await reader.read()
            if (done) break
            if (value) entry.push(value)
          }
          entry.push(new Uint8Array(0), true)
        }
        zip.end()
      } catch (err) {
        controller.error(err)
      }
    }
  })
}

/* ------------------------------------------------------------------ */
/* Resolved files and public URLs                                      */
/* ------------------------------------------------------------------ */

export interface ResolvedFile {
  index: number
  key: string
  path: string
  size: number
}

/** All files of a resource, from its manifest or (legacy) its single key. */
export async function resolveFiles(event: H3Event, record: ResourceRecord): Promise<ResolvedFile[]> {
  if (record.assetPrefix) {
    const manifest = await readManifest(event, record.slug)
    if (manifest && manifest.files.length > 0) {
      return [...manifest.files]
        .sort((a, b) => a.index - b.index)
        .map(f => ({ index: f.index, key: f.key, path: f.originalPath || `${record.slug}-${f.index}`, size: f.size }))
    }
  }
  const key = record.primaryFileKey || record.storageKey
  if (!key) return []
  const fallbackName = record.originalFilename || `${record.slug}${record.extension ? `.${record.extension}` : ''}`
  return [{ index: 0, key, path: fallbackName, size: record.size }]
}

export function encodePath(path: string): string {
  return path.split('/').map(segment => encodeURIComponent(segment)).join('/')
}

export function fileUrl(slug: string, file: Pick<ResolvedFile, 'path'>): string {
  return `/f/${slug}/${encodePath(file.path)}`
}

export function downloadUrl(slug: string, index?: number): string {
  return index === undefined ? `/d/${slug}` : `/d/${slug}?file=${index}`
}

export function coverUrl(record: ResourceRecord): string | null {
  return record.coverKey ? `/c/${record.slug}` : null
}

/** Image shown on cards: the generated thumbnail, else the image itself, else the cover. */
export function thumbnailUrl(record: ResourceRecord): string | null {
  if (record.thumbKey) {
    // The version changes whenever the thumbnail does, so it can be cached for long.
    const version = record.thumbKey.split('/').pop()?.split('.')[0] ?? '0'
    return `/t/${record.slug}?v=${version}`
  }
  const primaryName = record.originalFilename || `x.${record.extension}`
  if (fileKindFor(primaryName, record.mimeType) === 'image') {
    return `/f/${record.slug}/${encodePath(primaryName)}`
  }
  return coverUrl(record)
}

/**
 * What a thumbnail should be rendered from: the cover, else the primary file
 * when it is an image or a video. Null when there is nothing visual.
 */
export function thumbnailSource(record: ResourceRecord): { url: string; kind: 'image' | 'video' } | null {
  if (record.coverKey) return { url: `/c/${record.slug}`, kind: 'image' }
  const primaryName = record.originalFilename || `x.${record.extension}`
  const kind = fileKindFor(primaryName, record.mimeType)
  if (kind === 'image' || kind === 'video') return { url: `/f/${record.slug}/${encodePath(primaryName)}`, kind }
  return null
}

export function toPublicFile(slug: string, file: ResolvedFile): PublicResourceFile {
  const type = fileTypeFor(file.path)
  return {
    index: file.index,
    path: file.path,
    name: file.path.split('/').pop() ?? file.path,
    size: file.size,
    kind: fileKindFor(file.path),
    language: type.language ?? null,
    url: fileUrl(slug, file),
    downloadUrl: downloadUrl(slug, file.index)
  }
}

export function findFileByPath(files: ResolvedFile[], requested: string): ResolvedFile | null {
  const exact = files.find(f => f.path === requested)
  if (exact) return exact
  // Legacy URLs and hand-typed links may use just the file name.
  const byName = files.filter(f => (f.path.split('/').pop() ?? '') === requested)
  return byName.length === 1 ? byName[0]! : null
}

export function contentTypeFor(path: string): string {
  return fileTypeFor(path).mime
}


/* ------------------------------------------------------------------ */
/* ZIP central directory listing                                       */
/* ------------------------------------------------------------------ */

export interface ArchiveEntry {
  path: string
  size: number
  compressedSize: number
  isDirectory: boolean
}

const EOCD_SIGNATURE = 0x06054b50
const CDH_SIGNATURE = 0x02014b50
const MAX_TAIL_BYTES = 65_557 + 1024
const MAX_CENTRAL_DIRECTORY_BYTES = 4 * 1024 * 1024
const MAX_ENTRIES = 5000

/**
 * List a ZIP archive's entries by reading only its tail (end-of-central-
 * directory record) and central directory with ranged reads. ZIP64 archives
 * and archives with comments longer than 64 KB are reported as unreadable.
 */
export async function listZipEntries(storage: StorageBackend, key: string): Promise<ArchiveEntry[] | null> {
  const head = await storage.head(key)
  if (!head || head.size < 22) return null

  const tailObject = await storage.get(key, { range: { suffix: Math.min(MAX_TAIL_BYTES, head.size) } })
  if (!tailObject) return null
  const tail = await readAllBytes(tailObject.body)
  const view = new DataView(tail.buffer, tail.byteOffset, tail.byteLength)

  let eocd = -1
  for (let i = tail.byteLength - 22; i >= 0; i -= 1) {
    if (view.getUint32(i, true) === EOCD_SIGNATURE) { eocd = i; break }
  }
  if (eocd < 0) return null

  const entryCount = view.getUint16(eocd + 10, true)
  const cdSize = view.getUint32(eocd + 12, true)
  const cdOffset = view.getUint32(eocd + 16, true)
  if (cdOffset === 0xffffffff || cdSize === 0xffffffff || entryCount === 0xffff) return null
  if (cdSize > MAX_CENTRAL_DIRECTORY_BYTES || cdOffset + cdSize > head.size) return null

  const cdObject = await storage.get(key, { range: { offset: cdOffset, length: cdSize } })
  if (!cdObject) return null
  const cd = await readAllBytes(cdObject.body)
  const cdView = new DataView(cd.buffer, cd.byteOffset, cd.byteLength)
  const decoder = new TextDecoder('utf-8', { fatal: false })

  const entries: ArchiveEntry[] = []
  let p = 0
  while (p + 46 <= cd.byteLength && entries.length < MAX_ENTRIES) {
    if (cdView.getUint32(p, true) !== CDH_SIGNATURE) break
    const compressedSize = cdView.getUint32(p + 20, true)
    const size = cdView.getUint32(p + 24, true)
    const nameLength = cdView.getUint16(p + 28, true)
    const extraLength = cdView.getUint16(p + 30, true)
    const commentLength = cdView.getUint16(p + 32, true)
    if (p + 46 + nameLength > cd.byteLength) break
    const rawName = decoder.decode(cd.subarray(p + 46, p + 46 + nameLength))
    const path = sanitizeRelativePath(rawName)
    const isDirectory = rawName.endsWith('/')
    if (!rawName.startsWith('__MACOSX/') && !/(^|\/)\.DS_Store$/.test(rawName)) {
      entries.push({ path, size, compressedSize, isDirectory })
    }
    p += 46 + nameLength + extraLength + commentLength
  }
  return entries
}
