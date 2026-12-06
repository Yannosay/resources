import { UPLOAD_LIMITS } from '~~/shared/resource'

/*
 * Browser side of the direct-upload API (see server/utils/upload-session.ts).
 * Files go straight to storage in parallel; large files are split into parts.
 * Each request is retried a few times so a flaky connection does not lose a
 * multi-gigabyte upload.
 */

export interface UploadItem {
  file: File
  /** Path inside the resource, e.g. "src/main.ts" for folder uploads. */
  path: string
}

export interface UploadProgress {
  loaded: number
  total: number
}

interface StartResponse {
  uploadId: string
  files: Array<{ index: number; mode: 'single' | 'multipart'; partCount: number }>
}

const CONCURRENCY = 3
const RETRIES = 3

export class UploadCancelled extends Error {
  constructor() { super('Upload cancelled') }
}

/** Human-readable message from a $fetch / XHR failure. */
export function errorMessage(err: unknown, fallback = 'Something went wrong. Please try again.'): string {
  const e = err as { data?: { statusMessage?: string; message?: string }; statusMessage?: string; message?: string }
  const msg = e?.data?.statusMessage || e?.data?.message || e?.statusMessage
  if (msg && !/^\[?(GET|POST|PUT|PATCH|DELETE)\]?/.test(msg)) return msg
  if (err instanceof UploadCancelled) return 'Upload cancelled.'
  return fallback
}

function put(url: string, body: Blob, onProgress: (loaded: number) => void, signal: AbortSignal): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open('PUT', url)
    xhr.responseType = 'json'
    xhr.upload.onprogress = e => onProgress(e.loaded)
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) resolve(xhr.response)
      else reject(Object.assign(new Error(`HTTP ${xhr.status}`), { status: xhr.status, data: xhr.response }))
    }
    xhr.onerror = () => reject(Object.assign(new Error('Network error'), { status: 0 }))
    const abort = (): void => { xhr.abort(); reject(new UploadCancelled()) }
    if (signal.aborted) return abort()
    signal.addEventListener('abort', abort, { once: true })
    xhr.send(body)
  })
}

async function withRetry<T>(task: () => Promise<T>, signal: AbortSignal): Promise<T> {
  let lastError: unknown
  for (let attempt = 0; attempt < RETRIES; attempt += 1) {
    if (signal.aborted) throw new UploadCancelled()
    try {
      return await task()
    } catch (err) {
      lastError = err
      const status = (err as { status?: number }).status ?? 0
      // Client errors (wrong size, expired upload) will not fix themselves.
      if (err instanceof UploadCancelled || (status >= 400 && status < 500)) throw err
      await new Promise(r => setTimeout(r, 800 * 2 ** attempt))
    }
  }
  throw lastError
}

async function pool(jobs: Array<() => Promise<void>>, limit: number): Promise<void> {
  let next = 0
  const workers = Array.from({ length: Math.min(limit, jobs.length) }, async () => {
    while (next < jobs.length) {
      const job = jobs[next++]!
      await job()
    }
  })
  await Promise.all(workers)
}

/**
 * Upload files and return the upload id, ready for
 * POST /api/admin/uploads/<id>/commit.
 */
export async function uploadFiles(options: {
  purpose: 'create' | 'replace'
  slug: string
  category?: string
  items: UploadItem[]
  signal: AbortSignal
  onProgress: (p: UploadProgress) => void
}): Promise<string> {
  const { items, signal } = options
  const start = await $fetch<StartResponse>('/api/admin/uploads', {
    method: 'POST',
    body: {
      purpose: options.purpose,
      slug: options.slug,
      category: options.category,
      files: items.map(i => ({ path: i.path, size: i.file.size }))
    }
  })

  const total = items.reduce((s, i) => s + i.file.size, 0)
  const loaded = new Map<string, number>()
  const report = (): void => {
    let sum = 0
    for (const v of loaded.values()) sum += v
    options.onProgress({ loaded: Math.min(sum, total), total })
  }

  const jobs: Array<() => Promise<void>> = []
  const multipartParts = new Map<number, Array<{ partNumber: number; etag: string }>>()

  for (const plan of start.files) {
    const item = items[plan.index]!
    const base = `/api/admin/uploads/${start.uploadId}/${plan.index}`
    if (plan.mode === 'single') {
      jobs.push(() => withRetry(() => put(base, item.file, (n) => { loaded.set(`${plan.index}`, n); report() }, signal), signal).then(() => {
        loaded.set(`${plan.index}`, item.file.size); report()
      }))
      continue
    }
    multipartParts.set(plan.index, [])
    for (let part = 1; part <= plan.partCount; part += 1) {
      const from = (part - 1) * UPLOAD_LIMITS.PART_BYTES
      const blob = item.file.slice(from, Math.min(from + UPLOAD_LIMITS.PART_BYTES, item.file.size))
      const id = `${plan.index}:${part}`
      jobs.push(async () => {
        const result = await withRetry(() => put(`${base}?part=${part}`, blob, (n) => { loaded.set(id, n); report() }, signal), signal) as { partNumber: number; etag: string }
        loaded.set(id, blob.size); report()
        multipartParts.get(plan.index)!.push({ partNumber: result.partNumber, etag: result.etag })
      })
    }
  }

  try {
    await pool(jobs, CONCURRENCY)
    for (const [index, parts] of multipartParts) {
      await $fetch(`/api/admin/uploads/${start.uploadId}/${index}/complete`, { method: 'POST', body: { parts } })
    }
  } catch (err) {
    await $fetch(`/api/admin/uploads/${start.uploadId}`, { method: 'DELETE' }).catch(() => undefined)
    throw err
  }
  return start.uploadId
}

/** Relative path of a picked file (keeps folder structure for folder uploads). */
export function pathOf(file: File): string {
  return file.webkitRelativePath && file.webkitRelativePath.length > 0 ? file.webkitRelativePath : file.name
}

interface FsEntry {
  isFile: boolean
  isDirectory: boolean
  name: string
  fullPath: string
  file?: (cb: (f: File) => void, err: (e: unknown) => void) => void
  createReader?: () => { readEntries: (cb: (entries: FsEntry[]) => void, err: (e: unknown) => void) => void }
}

async function walkEntry(entry: FsEntry, out: UploadItem[]): Promise<void> {
  if (entry.isFile && entry.file) {
    const file = await new Promise<File>((resolve, reject) => entry.file!(resolve, reject))
    out.push({ file, path: entry.fullPath.replace(/^\/+/, '') })
    return
  }
  if (entry.isDirectory && entry.createReader) {
    const reader = entry.createReader()
    // readEntries returns at most ~100 entries per call; keep reading until empty.
    while (true) {
      const batch = await new Promise<FsEntry[]>((resolve, reject) => reader.readEntries(resolve, reject))
      if (batch.length === 0) break
      for (const child of batch) await walkEntry(child, out)
    }
  }
}

/** Files from a drop event, including the contents of dropped folders. */
export async function itemsFromDrop(event: DragEvent): Promise<UploadItem[]> {
  const dt = event.dataTransfer
  if (!dt) return []
  const entries = Array.from(dt.items ?? [])
    .map(i => (i.webkitGetAsEntry?.() ?? null) as unknown as FsEntry | null)
    .filter((e): e is FsEntry => e !== null)
  if (entries.length === 0) return Array.from(dt.files).map(file => ({ file, path: file.name }))
  const out: UploadItem[] = []
  for (const entry of entries) await walkEntry(entry, out)
  return out
}
