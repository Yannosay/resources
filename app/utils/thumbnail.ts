/*
 * Card thumbnails are rendered in the uploader's browser (Cloudflare image
 * resizing is not available on this plan) and stored next to the resource.
 * Images are scaled to at most 640x400 and saved as WebP; videos use a frame
 * about a second in.
 */

const MAX_W = 640
const MAX_H = 400

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.decoding = 'async'
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('Image could not be decoded'))
    img.src = src
  })
}

function videoFrame(src: string): Promise<HTMLVideoElement> {
  return new Promise((resolve, reject) => {
    const video = document.createElement('video')
    video.muted = true
    video.playsInline = true
    video.preload = 'auto'
    const fail = (): void => reject(new Error('Video frame could not be read'))
    const timer = setTimeout(fail, 20000)
    video.onerror = () => { clearTimeout(timer); fail() }
    video.onloadedmetadata = () => {
      video.currentTime = Math.min(1, (video.duration || 2) / 10)
    }
    video.onseeked = () => { clearTimeout(timer); resolve(video) }
    video.src = src
  })
}

export async function renderThumbnail(src: string, kind: 'image' | 'video'): Promise<Blob> {
  const media = kind === 'video' ? await videoFrame(src) : await loadImage(src)
  const w = media instanceof HTMLVideoElement ? media.videoWidth : (media.naturalWidth || MAX_W)
  const h = media instanceof HTMLVideoElement ? media.videoHeight : (media.naturalHeight || MAX_H)
  if (!w || !h) throw new Error('Media has no dimensions')
  // Scale so the media covers the 640x400 card (cropping the overflow), never upscaling.
  const s = Math.min(1, Math.max(MAX_W / w, MAX_H / h))
  const canvas = document.createElement('canvas')
  canvas.width = Math.min(MAX_W, Math.round(w * s))
  canvas.height = Math.min(MAX_H, Math.round(h * s))
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas unavailable')
  ctx.imageSmoothingQuality = 'high'
  const dw = w * s
  const dh = h * s
  ctx.drawImage(media, (canvas.width - dw) / 2, (canvas.height - dh) / 2, dw, dh)
  if (media instanceof HTMLVideoElement) media.removeAttribute('src')
  const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/webp', 0.82))
  if (!blob || blob.type !== 'image/webp') {
    // Safari before 17 cannot encode WebP; JPEG is accepted too.
    const jpeg = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.85))
    if (!jpeg) throw new Error('Could not encode thumbnail')
    return jpeg
  }
  return blob
}

export async function uploadThumbnail(slug: string, blob: Blob): Promise<void> {
  await $fetch(`/api/admin/resources/${slug}/thumbnail`, {
    method: 'PUT',
    body: blob,
    headers: { 'content-type': blob.type }
  })
}

/** Render and store a thumbnail. Failures are swallowed: thumbnails are an optimisation. */
export async function generateThumbnail(slug: string, source: { url: string; kind: 'image' | 'video' }): Promise<boolean> {
  try {
    await uploadThumbnail(slug, await renderThumbnail(source.url, source.kind))
    return true
  } catch (err) {
    console.warn(`[thumbnail] ${slug}:`, err)
    return false
  }
}
