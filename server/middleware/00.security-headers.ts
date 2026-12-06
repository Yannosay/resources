/*
 * Security headers for every response served by the Worker. Cloudflare
 * Pages applies public/_headers only to static assets, not to SSR pages or
 * API responses, so they are set here. File routes (/f, /d, /c) replace the
 * CSP and frame options with stricter, file-specific values.
 */
const PAGE_CSP = [
  "default-src 'self'",
  // Nuxt inlines its hydration payload as a script.
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "media-src 'self' blob:",
  "font-src 'self' data: blob:",
  "connect-src 'self'",
  // PDFs are previewed in a same-origin frame.
  "frame-src 'self'",
  "frame-ancestors 'none'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  'upgrade-insecure-requests'
].join('; ')

export default defineEventHandler((event) => {
  setHeader(event, 'X-Content-Type-Options', 'nosniff')
  setHeader(event, 'Referrer-Policy', 'strict-origin-when-cross-origin')
  setHeader(event, 'Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()')
  setHeader(event, 'Cross-Origin-Opener-Policy', 'same-origin')
  setHeader(event, 'X-Frame-Options', 'DENY')
  if (!import.meta.dev) {
    setHeader(event, 'Strict-Transport-Security', 'max-age=31536000; includeSubDomains')
    setHeader(event, 'Content-Security-Policy', PAGE_CSP)
  }
})
