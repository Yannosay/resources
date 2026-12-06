# Security

## Reporting a vulnerability

Do not open a public issue. Email security@yannosay.com with a description,
reproduction steps and the potential impact. We acknowledge within 3
business days.

## Threat model

- The public network is hostile.
- Team members can upload files. Uploaded files are untrusted content:
  a member's account can be compromised, and files come from third parties.
- The R2 bucket is never publicly accessible. Every byte is served by the
  Worker, which enforces the access policy below.
- Cloudflare is a trusted infrastructure provider.

## Access policy

Implemented once, in `server/utils/resource-access.ts`; every endpoint that
exposes a resource, its metadata or its bytes calls it.

| Resource                  | Page and metadata | File bytes (`/f`, `/d`, `/c`)          |
| ------------------------- | ----------------- | -------------------------------------- |
| `general`, published      | everyone          | everyone                               |
| `intern`, published       | team members      | everyone, at the direct URL            |
| `closed`                  | owner, admins     | owner, admins                          |
| draft or archived         | owner, admins     | owner, admins                          |

`intern` files are deliberately fetchable without signing in, so company
sites can embed them. Do not mark confidential files `intern`; use
`closed`.

Denied requests answer 404, so the existence of a resource is not leaked.
Visibility values that are not recognised (including legacy `private`)
are treated as `closed`. Legacy `public` maps to `general` and `unlisted`
to `intern`.

## Authentication

- Passwords: PBKDF2-SHA-256, 100,000 iterations, 16-byte random salt,
  constant-time comparison. 12 to 512 characters.
- A login for an unknown or disabled user still runs one PBKDF2
  verification, so response timing does not reveal which usernames exist.
- Login rate limits: 10 failures per IP and 5 per username per 15 minutes,
  stored in KV. KV is eventually consistent, so the limits are approximate.
- Sessions: 32 random bytes in an `HttpOnly`, `Secure`, `SameSite=Lax`
  cookie named `__Host-yr_session` (plain `yr_session` in local
  development). Only a SHA-256 hash of the token is stored in KV. Lifetime
  8 hours, or 30 days with "remember me".
- Every request re-reads the user record. A disabled or deleted user, or a
  role change, takes effect on the next request.
- Each user has a `sessionEpoch`. Changing the password increments it and
  signs out every other device. Disabling a user increments it too, so
  re-enabling does not revive old sessions. Sessions are also bound to the
  account's creation time, so a deleted account's sessions never carry
  over to a new account with the same username.
- First admin: the `NUXT_BOOTSTRAP_TOKEN` secret (at least 24 characters)
  allows creating one admin while no users exist. Remove the secret after
  bootstrapping.
- `POST /api/auth/bootstrap-reset` exists only in development builds and
  answers 404 in production.

## Cross-site request protection

State-changing API requests (anything other than GET, HEAD, OPTIONS outside
`/api/public/`) must carry an `Origin` header whose host matches `Host`.
Combined with `SameSite=Lax` cookies this blocks cross-site form posts and
fetches.

## Serving uploaded files

All file responses come from `server/utils/serve-file.ts`:

- `Content-Type` comes from our own extension table (`FILE_TYPES` in
  `shared/resource.ts`), never from the uploader. Source code, HTML and XML
  are served as `text/plain`.
- `X-Content-Type-Options: nosniff`.
- `Content-Security-Policy: default-src 'none'; ...; sandbox`, so a file
  opened directly (for example an SVG containing `<script>`) cannot run
  script on the site's origin. PDFs get `frame-ancestors 'self'` only,
  because browser PDF viewers do not run inside a CSP sandbox.
- `X-Frame-Options: SAMEORIGIN` (PDFs are previewed in a same-origin frame).
- Publicly fetchable files send `Access-Control-Allow-Origin: *` and
  `Cross-Origin-Resource-Policy: cross-origin`. Closed files send
  `Cross-Origin-Resource-Policy: same-origin` and `Cache-Control: private`.
- `intern` and `closed` files send `X-Robots-Tag: noindex`.
- Range requests, `ETag` and `If-None-Match` are supported.

Covers are accepted only if their magic bytes identify PNG, JPEG, GIF or
WebP. Avatars and banners are checked the same way.

## Page headers

`server/middleware/00.security-headers.ts` sets on every Worker response
(Cloudflare Pages applies `public/_headers` only to static assets, which
carry the same policy):

- `Content-Security-Policy` with `default-src 'self'`, `frame-ancestors 'none'`,
  `object-src 'none'`, `frame-src 'self'`. `script-src` allows
  `'unsafe-inline'` because Nuxt inlines its hydration payload.
- `Strict-Transport-Security`, `X-Frame-Options: DENY`,
  `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`,
  `Cross-Origin-Opener-Policy: same-origin`, `nosniff`.

## In-browser rendering of file contents

- Source code is highlighted with highlight.js, which escapes the text.
- Markdown is rendered with markdown-it with raw HTML disabled; its
  default link validation rejects `javascript:`, `vbscript:` and `file:`
  URLs. Links open with `rel="noopener noreferrer nofollow"`.
- Fonts are loaded through the `FontFace` API from the same origin.

## Known limitations

- KV has no transactions. Invite redemption and the login rate limit can
  be raced by concurrent requests. Single-use invites may, in a narrow race,
  be redeemed twice.
- Uploads are buffered in Worker memory (25 MB per file, 100 MB per
  resource).
- The download counter is batched per Worker isolate and flushed at most
  once a minute per resource, so it can undercount.
