// End-to-end checks against a running production build:
//
//   pnpm build
//   pnpm exec wrangler pages dev dist --port 8799 --persist-to .wrangler/e2e-state
//   pnpm test:e2e
//
// Uses a fresh local state: bootstraps the first admin with the
// NUXT_BOOTSTRAP_TOKEN from .dev.vars (or the environment), uploads
// fixtures, and checks access control, file serving, uploads, sessions and
// the audit log. Never point this at production.
import { readFileSync } from 'node:fs'
import { zipSync, strToU8 } from 'fflate'

const BASE = process.env.E2E_BASE_URL ?? 'http://127.0.0.1:8799'
if (!/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(BASE)) {
  console.error('Refusing to run against a non-local URL:', BASE)
  process.exit(2)
}
const ORIGIN = { Origin: BASE }
const TOKEN = process.env.NUXT_BOOTSTRAP_TOKEN
  ?? /NUXT_BOOTSTRAP_TOKEN=(.*)/.exec(readFileSync(process.argv[2] ?? '.dev.vars', 'utf8'))?.[1]?.trim().replace(/^"|"$/g, '')
if (!TOKEN) { console.error('NUXT_BOOTSTRAP_TOKEN not found'); process.exit(2) }

let failures = 0
function check(name, cond, extra = '') {
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? `  (${extra})` : ''}`)
  if (!cond) failures++
}

function cookieFrom(res) {
  const raw = res.headers.getSetCookie?.() ?? []
  return raw.map(c => c.split(';')[0]).filter(c => !c.endsWith('=')).join('; ')
}

async function req(path, opts = {}) {
  return fetch(BASE + path, { redirect: 'manual', ...opts })
}

// --- bootstrap an admin --------------------------------------------------
const PASSWORD = 'correct-horse-battery-staple-42'
let res = await req('/api/auth/signup', {
  method: 'POST', headers: { ...ORIGIN, 'content-type': 'application/json' },
  body: JSON.stringify({ token: TOKEN, username: 'yannosay', password: PASSWORD })
})
let admin = cookieFrom(res)
if (!admin) {
  res = await req('/api/auth/login', { method: 'POST', headers: { ...ORIGIN, 'content-type': 'application/json' }, body: JSON.stringify({ username: 'yannosay', password: PASSWORD }) })
  admin = cookieFrom(res)
}
check('admin session established', Boolean(admin), `status ${res.status}`)

// --- fixtures -------------------------------------------------------------
const png = Uint8Array.from(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64'))
function wav(seconds = 1, rate = 8000) {
  const n = seconds * rate, buf = Buffer.alloc(44 + n * 2)
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + n * 2, 4); buf.write('WAVEfmt ', 8)
  buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(1, 22); buf.writeUInt32LE(rate, 24)
  buf.writeUInt32LE(rate * 2, 28); buf.writeUInt16LE(2, 32); buf.writeUInt16LE(16, 34); buf.write('data', 36); buf.writeUInt32LE(n * 2, 40)
  for (let i = 0; i < n; i++) buf.writeInt16LE(Math.round(Math.sin(i / 10) * 8000), 44 + i * 2)
  return new Uint8Array(buf)
}
const evilSvg = strToU8('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(document.cookie)</script></svg>')
const zip = zipSync({ 'src/main.ts': strToU8('export const a = 1\n'), 'README.md': strToU8('# Hi\n') })

// Fixture metadata that each category requires.
const REQUIRED_META = { images: { altText: 'Test image' }, code: { language: 'TypeScript' } }

/** Create a resource through the real upload flow: declare, stream each file, commit. */
async function upload(slug, category, visibility, files, status = 'published') {
  const headers = { ...ORIGIN, cookie: admin, 'content-type': 'application/json' }
  let r = await req('/api/admin/uploads', {
    method: 'POST',
    headers,
    body: JSON.stringify({ purpose: 'create', slug, category, files: files.map(([name, data]) => ({ path: name, size: data.byteLength })) })
  })
  if (r.status === 409) { check(`upload ${slug}`, true, 'already exists'); return }
  const start = await r.json()
  for (const [i, [, data, type]] of files.entries()) {
    await req(`/api/admin/uploads/${start.uploadId}/${i}`, { method: 'PUT', headers: { ...ORIGIN, cookie: admin, 'content-type': type }, body: data })
  }
  r = await req(`/api/admin/uploads/${start.uploadId}/commit`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ title: `Test ${slug}`, description: 'desc', visibility, status, license: 'CC0 1.0', tags: 'a,b', metadata: REQUIRED_META[category] ?? {} })
  })
  check(`upload ${slug}`, r.status === 200, `status ${r.status} ${r.status >= 400 ? await r.text() : ''}`)
}

await upload('pub-image', 'images', 'general', [['photo.png', png, 'image/png']])
await upload('pub-audio', 'audio', 'general', [['tone.wav', wav(2), 'audio/wav']])
// Client claims text/html; server must ignore the claim.
await upload('pub-svg', 'images', 'general', [['evil.svg', evilSvg, 'text/html']])
await upload('pub-code', 'code', 'general', [['bundle.zip', zip, 'application/zip']])
await upload('pub-docs', 'documents', 'general', [['notes.md', strToU8('# Title\n\n<script>x</script> [bad](javascript:alert(1))'), 'text/markdown'], ['readme.txt', strToU8('hello'), 'text/plain']])
await upload('int-image', 'images', 'intern', [['article.png', png, 'image/png']])
await upload('closed-doc', 'documents', 'closed', [['secret.txt', strToU8('secret'), 'text/plain']])
await upload('draft-doc', 'documents', 'general', [['draft.txt', strToU8('draft'), 'text/plain']], 'draft')

// --- anonymous access matrix ----------------------------------------------
const list = await (await req('/api/public/resources')).json()
const slugs = list.resources.map(r => r.slug).sort()
check('anonymous list contains only public+published', JSON.stringify(slugs) === JSON.stringify(['pub-audio', 'pub-code', 'pub-docs', 'pub-image', 'pub-svg']), slugs.join(','))
const audioOnly = await (await req('/api/public/resources?category=audio')).json()
check('category filter returns only that category', audioOnly.resources.length > 0 && audioOnly.resources.every(r => r.category === 'audio'))
check('thumbnail uses clean /f URL', list.resources.find(r => r.slug === 'pub-image')?.thumbnailUrl === '/f/pub-image/photo.png')

check('anon: intern page metadata hidden', (await req('/api/public/resources/int-image')).status === 404)
check('anon: closed page hidden', (await req('/api/public/resources/closed-doc')).status === 404)
check('anon: draft page hidden', (await req('/api/public/resources/draft-doc')).status === 404)
check('anon: closed file hidden', (await req('/f/closed-doc/secret.txt')).status === 404)
check('anon: closed download hidden', (await req('/d/closed-doc')).status === 404)
check('anon: draft file hidden', (await req('/f/draft-doc/draft.txt')).status === 404)
check('anon: closed text endpoint hidden', (await req('/api/public/resources/closed-doc/text')).status === 404)
check('anon: SSR page for intern resource 404s', (await req('/resource/int-image')).status === 404)

res = await req('/f/int-image/article.png')
check('anon: intern file fetchable at clean URL', res.status === 200)
check('intern file has CORS for company sites', res.headers.get('access-control-allow-origin') === '*')
check('intern file is noindex', (res.headers.get('x-robots-tag') ?? '').includes('noindex'))

// --- legacy URLs ------------------------------------------------------------
res = await req('/api/public/resources/int-image/download?file=0&inline=1')
check('legacy inline URL redirects to /f', res.status === 301 && res.headers.get('location') === '/f/int-image/article.png', `${res.status} ${res.headers.get('location')}`)
res = await req('/api/public/resources/pub-image/download')
check('legacy download URL redirects to /d', res.status === 301 && res.headers.get('location') === '/d/pub-image')
check('legacy URL for closed resource 404s', (await req('/api/public/resources/closed-doc/download?inline=1')).status === 404)
res = await req('/f/pub-image')
check('/f/<slug> redirects to primary file', res.status === 302 && res.headers.get('location') === '/f/pub-image/photo.png')

// --- file serving ----------------------------------------------------------
res = await req('/f/pub-svg/evil.svg')
check('SVG served as image/svg+xml despite text/html claim', res.headers.get('content-type') === 'image/svg+xml', res.headers.get('content-type'))
check('file CSP sandboxes scripts', (res.headers.get('content-security-policy') ?? '').includes('sandbox'))
check('nosniff on files', res.headers.get('x-content-type-options') === 'nosniff')

res = await req('/f/pub-audio/tone.wav', { headers: { Range: 'bytes=0-99' } })
check('Range request returns 206', res.status === 206, String(res.status))
check('Content-Range correct', res.headers.get('content-range') === `bytes 0-99/${44 + 16000 * 2}`, res.headers.get('content-range'))
check('206 body is 100 bytes', (await res.arrayBuffer()).byteLength === 100)
res = await req('/f/pub-audio/tone.wav', { headers: { Range: 'bytes=999999-' } })
check('unsatisfiable range returns 416', res.status === 416)
const etag = (await req('/f/pub-image/photo.png')).headers.get('etag')
check('conditional GET returns 304', (await req('/f/pub-image/photo.png', { headers: { 'If-None-Match': etag } })).status === 304)

res = await req('/d/pub-image')
check('download is attachment', (res.headers.get('content-disposition') ?? '').startsWith('attachment'))
res = await req('/d/pub-docs')
const zipBytes = new Uint8Array(await res.arrayBuffer())
check('multi-file download is a zip', res.headers.get('content-type') === 'application/zip' && zipBytes[0] === 0x50 && zipBytes[1] === 0x4b)

// --- viewer APIs -------------------------------------------------------------
const contents = await (await req('/api/public/resources/pub-code/contents?file=0')).json()
check('zip contents listed', contents.supported && contents.entries.map(e => e.path).sort().join() === 'README.md,src/main.ts', JSON.stringify(contents))
const text = await (await req('/api/public/resources/pub-docs/text?file=1')).json()
check('text endpoint returns file text', text.text === 'hello' && text.language === 'plaintext')
const detail = await (await req('/api/public/resources/pub-docs')).json()
check('detail lists files with kinds', detail.files.map(f => f.kind).join() === 'markdown,text')
check('detail does not expose storage keys', !JSON.stringify(detail).includes('resources/pub-docs/files'))

// --- page security headers ----------------------------------------------------
res = await req('/browse')
check('pages get CSP', (res.headers.get('content-security-policy') ?? '').includes("frame-ancestors 'none'"))
check('pages get HSTS', Boolean(res.headers.get('strict-transport-security')))
check('reset endpoint disabled in production build', (await req('/api/auth/bootstrap-reset', { method: 'POST', headers: { ...ORIGIN, cookie: admin } })).status === 404)
check('bootstrap-status leaks nothing extra', JSON.stringify(Object.keys(await (await req('/api/auth/bootstrap-status')).json())) === '["available"]')

// --- member view ---------------------------------------------------------
const team = await (await req('/api/public/resources?scope=team', { headers: { cookie: admin } })).json()
check('admin team scope shows intern, closed and draft', ['closed-doc', 'draft-doc', 'int-image'].every(s => team.resources.some(r => r.slug === s)))
check('admin can open closed page', (await req('/api/public/resources/closed-doc', { headers: { cookie: admin } })).status === 200)

// --- sessions ---------------------------------------------------------------
const second = cookieFrom(await req('/api/auth/login', { method: 'POST', headers: { ...ORIGIN, 'content-type': 'application/json' }, body: JSON.stringify({ username: 'yannosay', password: PASSWORD }) }))
check('second session works', (await (await req('/api/auth/session', { headers: { cookie: second } })).json()).authenticated === true)
res = await req('/api/auth/password', { method: 'PATCH', headers: { ...ORIGIN, cookie: admin, 'content-type': 'application/json' }, body: JSON.stringify({ currentPassword: PASSWORD, newPassword: PASSWORD + '!' }) })
let rotated = cookieFrom(res) || admin
check('password change ok', res.status === 200, String(res.status))
check('password change revokes other sessions', (await (await req('/api/auth/session', { headers: { cookie: second } })).json()).authenticated === false)
check('current device stays signed in', (await (await req('/api/auth/session', { headers: { cookie: rotated } })).json()).authenticated === true)
// restore password for re-runs
rotated = cookieFrom(await req('/api/auth/password', { method: 'PATCH', headers: { ...ORIGIN, cookie: rotated, 'content-type': 'application/json' }, body: JSON.stringify({ currentPassword: PASSWORD + '!', newPassword: PASSWORD }) })) || rotated

check('cross-origin mutation rejected', (await req('/api/auth/logout', { method: 'POST', headers: { Origin: 'https://evil.example', cookie: rotated } })).status === 403)


// --- direct uploads (phase 2) ------------------------------------------------
const RUN = Date.now().toString(36)
const J = { ...ORIGIN, cookie: rotated, 'content-type': 'application/json' }
async function startUpload(body) {
  const r = await req('/api/admin/uploads', { method: 'POST', headers: J, body: JSON.stringify(body) })
  return { status: r.status, json: await r.json().catch(() => null) }
}
async function putBytes(url, bytes) {
  return req(url, { method: 'PUT', headers: { ...ORIGIN, cookie: rotated, 'content-type': 'application/octet-stream' }, body: bytes })
}

// Folder upload of a code project including non-code files.
const codeSlug = `code-${RUN}`
let st = await startUpload({ purpose: 'create', slug: codeSlug, category: 'code', files: [{ path: 'proj/src/a.ts', size: 12 }, { path: 'proj/README.md', size: 6 }, { path: 'proj/logo.png', size: png.byteLength }] })
check('code folder with md/png accepted', st.status === 200, JSON.stringify(st.json))
res = await req(`/api/admin/uploads/${st.json.uploadId}/commit`, { method: 'POST', headers: J, body: JSON.stringify({ title: 'Early' }) })
check('commit before upload is rejected', res.status === 409)
res = await putBytes(`/api/admin/uploads/${st.json.uploadId}/0`, strToU8('wrong length'.repeat(3)))
check('wrong body length rejected', res.status === 422, String(res.status))
await putBytes(`/api/admin/uploads/${st.json.uploadId}/0`, strToU8('const a = 1\n'))
await putBytes(`/api/admin/uploads/${st.json.uploadId}/1`, strToU8('# Proj'))
await putBytes(`/api/admin/uploads/${st.json.uploadId}/2`, png)
res = await req(`/api/admin/uploads/${st.json.uploadId}/commit`, { method: 'POST', headers: J, body: JSON.stringify({
  title: 'Project', visibility: 'general', status: 'published', license: 'MIT', tags: ['x'],
  metadata: { language: 'TypeScript', bogus: 'dropped' }
}) })
check('commit creates resource', res.status === 200, String(res.status))
let d = await (await req(`/api/public/resources/${codeSlug}`)).json()
check('created resource lists 3 files with paths', d.files?.map(f => f.path).join() === 'proj/src/a.ts,proj/README.md,proj/logo.png', JSON.stringify(d.files?.map(f => f.path)))
check('unknown metadata dropped', d.metadata && !('bogus' in d.metadata) && d.metadata.language === 'TypeScript')
res = await req(`/f/${codeSlug}/proj/src/a.ts`)
check('nested file served at clean path', res.status === 200 && (await res.text()) === 'const a = 1\n')

st = await startUpload({ purpose: 'create', slug: `bad-${RUN}`, category: 'audio', files: [{ path: 'x.exe', size: 5 }] })
check('wrong type for category rejected at start', st.status === 422)
st = await startUpload({ purpose: 'create', slug: 'pub-image', category: 'images', files: [{ path: 'a.png', size: 5 }] })
check('taken slug rejected at start', st.status === 409)

// Multipart: a ~70 MB file split into 32 MB parts would be single; force multipart with >90 MB.
const bigSize = 95 * 1024 * 1024 + 123
const big = new Uint8Array(bigSize); for (let i = 0; i < bigSize; i += 4096) big[i] = (i / 4096) & 255
const vidSlug = `video-${RUN}`
st = await startUpload({ purpose: 'create', slug: vidSlug, category: 'video', files: [{ path: 'clip.mp4', size: bigSize }] })
check('large file planned as multipart', st.json?.files?.[0]?.mode === 'multipart' && st.json.files[0].partCount === 3, JSON.stringify(st.json?.files))
const PART = 32 * 1024 * 1024
const parts = []
for (let n = 1; n <= 3; n++) {
  const r = await putBytes(`/api/admin/uploads/${st.json.uploadId}/0?part=${n}`, big.subarray((n - 1) * PART, Math.min(n * PART, bigSize)))
  parts.push(await r.json())
}
res = await req(`/api/admin/uploads/${st.json.uploadId}/0/complete`, { method: 'POST', headers: J, body: JSON.stringify({ parts }) })
check('multipart complete', res.status === 200, String(res.status))
res = await req(`/api/admin/uploads/${st.json.uploadId}/commit`, { method: 'POST', headers: J, body: JSON.stringify({ title: 'Clip', visibility: 'general', status: 'published', license: 'CC0 1.0' }) })
check('multipart commit', res.status === 200)
res = await req(`/f/${vidSlug}/clip.mp4`, { headers: { Range: `bytes=${bigSize - 4096 * 2}-` } })
const tail = new Uint8Array(await res.arrayBuffer())
check('multipart object byte-exact at the end', res.status === 206 && tail.byteLength === 8192 && tail[0] === big[bigSize - 8192], `${res.status} ${tail.byteLength}`)

// Replace files
st = await startUpload({ purpose: 'replace', slug: codeSlug, files: [{ path: 'proj/src/a.ts', size: 14 }] })
await putBytes(`/api/admin/uploads/${st.json.uploadId}/0`, strToU8('const a = 42\n\n'))
res = await req(`/api/admin/uploads/${st.json.uploadId}/commit`, { method: 'POST', headers: J, body: '{}' })
check('replace commit', res.status === 200)
res = await req(`/f/${codeSlug}/proj/src/a.ts`)
check('same direct URL serves replaced file', (await res.text()) === 'const a = 42\n\n')
check('removed file is gone', (await req(`/f/${codeSlug}/proj/README.md`)).status === 404)

// Cover
res = await req(`/api/admin/resources/${vidSlug}/cover`, { method: 'PUT', headers: { ...ORIGIN, cookie: rotated, 'content-type': 'image/png' }, body: png })
check('cover upload', res.status === 200)
res = await req(`/c/${vidSlug}`)
check('cover served as png', res.status === 200 && res.headers.get('content-type') === 'image/png')
res = await req(`/api/admin/resources/${vidSlug}/cover`, { method: 'PUT', headers: { ...ORIGIN, cookie: rotated, 'content-type': 'image/png' }, body: strToU8('<svg/>') })
check('non-image cover rejected', res.status === 422)
check('anonymous cannot set cover', (await req(`/api/admin/resources/${vidSlug}/cover`, { method: 'PUT', headers: ORIGIN, body: png })).status === 401)

// Audit, sitemap, health
await new Promise(r => setTimeout(r, 500))
const audit = await (await req('/api/admin/audit', { headers: { cookie: rotated } })).json()
const actions = new Set(audit.entries.map(e => e.action))
check('audit records creates, replaces, covers, logins', ['resource.created', 'resource.files_replaced', 'resource.cover_changed', 'auth.login', 'auth.password_changed'].every(a => actions.has(a)), [...actions].join(','))
check('audit newest first', audit.entries.length > 1 && audit.entries[0].at >= audit.entries[audit.entries.length - 1].at)
check('anonymous cannot read audit', (await req('/api/admin/audit')).status === 401)
const sitemap = await (await req('/sitemap.xml')).text()
check('sitemap lists public resource', sitemap.includes('/resource/pub-image'))
check('sitemap excludes internal/closed', !sitemap.includes('int-image') && !sitemap.includes('closed-doc'))
const health = await req('/api/health')
check('health endpoint ok', health.status === 200 && (await health.json()).ok === true)

// Thumbnails
res = await req(`/api/admin/resources/${vidSlug}/thumbnail`, { method: 'PUT', headers: { ...ORIGIN, cookie: rotated, 'content-type': 'image/png' }, body: png })
check('thumbnail upload', res.status === 200, String(res.status))
let pubList = await (await req('/api/public/resources')).json()
const thumb = pubList.resources.find(r => r.slug === vidSlug)?.thumbnailUrl ?? ''
check('list uses versioned /t thumbnail', /^\/t\/video-[a-z0-9]+\?v=[a-z0-9]+$/.test(thumb), thumb)
res = await req(thumb)
check('thumbnail served immutable', res.status === 200 && (res.headers.get('cache-control') ?? '').includes('immutable'))
res = await req(`/api/admin/resources/${vidSlug}/thumbnail`, { method: 'PUT', headers: { ...ORIGIN, cookie: rotated, 'content-type': 'image/png' }, body: strToU8('not an image') })
check('non-image thumbnail rejected', res.status === 422)
await req(`/api/admin/resources/${vidSlug}/cover`, { method: 'PUT', headers: { ...ORIGIN, cookie: rotated, 'content-type': 'image/png' }, body: png })
const afterCover = await (await req(`/api/admin/resources/${vidSlug}`, { headers: { cookie: rotated } })).json()
check('new cover clears thumbnail for regeneration', afterCover.hasThumbnail === false && afterCover.thumbnailSource?.url === `/c/${vidSlug}`)

// Storage maintenance
check('anonymous cannot scan storage', (await req('/api/admin/maintenance/storage')).status === 401)
const scan = await (await req('/api/admin/maintenance/storage', { headers: { cookie: rotated } })).json()
check('storage scan reports', typeof scan.scanned === 'number' && scan.scanned > 0 && typeof scan.orphanCount === 'number', JSON.stringify(scan).slice(0, 120))
check('fresh objects are never orphans', scan.orphanCount === 0)

// Required fields are enforced by the server, not just the form
{
  const J2 = { ...ORIGIN, cookie: rotated, 'content-type': 'application/json' }
  const mk = async (slug, category) => {
    const r = await req('/api/admin/uploads', { method: 'POST', headers: J2, body: JSON.stringify({ purpose: 'create', slug, category, files: [{ path: category === 'code' ? 'a.ts' : 'a.txt', size: 3 }] }) })
    const j = await r.json()
    await putBytes(`/api/admin/uploads/${j.uploadId}/0`, strToU8('abc'))
    return j.uploadId
  }
  const commit = (id, body) => req(`/api/admin/uploads/${id}/commit`, { method: 'POST', headers: J2, body: JSON.stringify(body) })
  const base = { title: 'Valid', visibility: 'general', status: 'published', license: 'MIT' }

  let id = await mk(`v-code-${RUN}`, 'code')
  let r = await commit(id, base)
  let body = await r.json()
  check('missing required category field rejected', r.status === 422 && body.data?.fields?.['metadata.language'] === 'Language is required.', JSON.stringify(body).slice(0, 160))
  r = await commit(id, { ...base, visibility: undefined, metadata: { language: 'Go' } })
  body = await r.json()
  check('missing visibility rejected', r.status === 422 && Boolean(body.data?.fields?.visibility))
  r = await commit(id, { ...base, license: 'CC BY 4.0', metadata: { language: 'Go' } })
  body = await r.json()
  check('CC BY without attribution rejected', r.status === 422 && Boolean(body.data?.fields?.attribution))
  r = await commit(id, { ...base, metadata: { language: 'Go' } })
  check('valid draft accepted after fixes', r.status === 200, String(r.status))
  check('resource exists only after the valid commit', (await req(`/api/public/resources/v-code-${RUN}`)).status === 200)

  r = await req(`/api/admin/resources/v-code-${RUN}`, { method: 'PATCH', headers: J2, body: JSON.stringify({ title: '   ' }) })
  body = await r.json()
  check('edit cannot clear a required title', r.status === 422 && Boolean(body.data?.fields?.title))
  r = await req(`/api/admin/resources/v-code-${RUN}`, { method: 'PATCH', headers: J2, body: JSON.stringify({ metadata: { language: '' } }) })
  check('edit cannot clear a required category field', r.status === 422)
  await req(`/api/admin/resources/v-code-${RUN}`, { method: 'DELETE', headers: { ...ORIGIN, cookie: rotated } })

  const taken = await (await req('/api/admin/slugs/pub-image', { headers: { cookie: rotated } })).json()
  const free = await (await req(`/api/admin/slugs/free-${RUN}`, { headers: { cookie: rotated } })).json()
  const invalid = await (await req('/api/admin/slugs/bad--slug-', { headers: { cookie: rotated } })).json()
  check('slug check: taken / free / invalid', taken.available === false && free.available === true && invalid.available === false && Boolean(invalid.reason))
  check('slug check needs a session', (await req(`/api/admin/slugs/free-${RUN}`)).status === 401)
  check('legacy one-shot upload endpoint is gone', [404, 405].includes((await req('/api/admin/resources', { method: 'POST', headers: { ...ORIGIN, cookie: rotated }, body: new FormData() })).status))
}

// Clean up created resources so reruns stay fast.
for (const slug of [codeSlug, vidSlug]) await req(`/api/admin/resources/${slug}`, { method: 'DELETE', headers: { ...ORIGIN, cookie: rotated } })
check('deleted resource files are gone', (await req(`/f/${vidSlug}/clip.mp4`)).status === 404 && (await req(`/c/${vidSlug}`)).status === 404)

console.log(failures === 0 ? '\nALL PASSED' : `\n${failures} FAILED`)
process.exit(failures ? 1 : 0)
