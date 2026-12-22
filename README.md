# Yannosay Resources

Resource library for Yannosay Productions: public downloads, internal assets
that company sites embed, and closed team files. Nuxt 4 on Cloudflare Pages,
with R2 for files and KV for metadata and sessions.

## Stack

- Nuxt 4 (Vue 3, Nitro), TypeScript strict, SCSS
- Cloudflare Pages Functions (`cloudflare-pages` Nitro preset)
- Cloudflare R2 (`RESOURCES_BUCKET`), never publicly exposed
- Cloudflare KV (`RESOURCES_KV`): resources, users, sessions, invites
- highlight.js and markdown-it for in-browser source and Markdown previews
- Self-hosted fonts (Unbounded, DM Serif Display, JetBrains Mono)

## Development

    pnpm install
    pnpm dev            # http://localhost:3000, R2/KV emulated under .data/

    pnpm build
    pnpm exec wrangler pages dev dist   # production build on the real Workers runtime

    pnpm typecheck      # vue-tsc over app and server

    # End-to-end tests against the production build (local state only)
    pnpm build
    pnpm exec wrangler pages dev dist --port 8799 --persist-to .wrangler/e2e-state
    pnpm test:e2e       # in a second terminal

CI (`.github/workflows/ci.yml`) runs the typecheck, the build and the
end-to-end suite on every push to `main` and every pull request.

## Deployment

    pnpm build
    pnpm exec wrangler pages deploy dist --project-name=yannosay-resources --branch=main

Bindings come from `wrangler.toml`. Secrets:

- `NUXT_BOOTSTRAP_TOKEN` (24+ characters): creates the first admin while no
  users exist. Delete it afterwards.

## Visibility

| Visibility | Who sees the page | Who can fetch the file           |
| ---------- | ----------------- | -------------------------------- |
| Public     | everyone          | everyone                         |
| Internal   | team members      | everyone with the direct URL     |
| Closed     | owner and admins  | owner and admins                 |

Drafts and archived resources are visible to their owner and admins only.
See SECURITY.md for the full policy.

## URLs

Pages:

- `/`, `/browse`, `/browse/<category>`, `/resource/<slug>`, `/u/<username>`
- `/about`, `/contact`, `/legal/*`
- `/admin/*`: dashboard, upload, edit, members, invites, settings

Files (stable, embeddable, served inline with range support):

- `/f/<slug>/<file path>`: one file, for `<img>`, `<audio>`, `fetch()` and so on
- `/f/<slug>`: redirects to the primary file
- `/d/<slug>`: download (a ZIP when the resource has several files)
- `/d/<slug>?file=<n>`: download one file
- `/c/<slug>`: cover or poster image
- `/t/<slug>?v=<version>`: card thumbnail (640px WebP, cached for a long time)

The old `/api/public/resources/<slug>/download[?file=n][&inline=1]` URLs
redirect permanently to the URLs above, so existing embeds keep working.

Other endpoints:

- `/sitemap.xml`: public resources and pages
- `GET /api/health`: KV and R2 reachability, for uptime monitoring

Team API (session required):

- `POST /api/admin/uploads`, `PUT /api/admin/uploads/<id>/<index>[?part=n]`,
  `POST /api/admin/uploads/<id>/<index>/complete`, `POST /api/admin/uploads/<id>/commit`:
  direct uploads to R2 (multipart above 90 MB, up to 5 GB per file), used both
  to create resources and to replace their files
- `PUT|DELETE /api/admin/resources/<slug>/cover`: set or remove the cover
- `GET /api/admin/audit`: audit log (admins)

Public API:

- `GET /api/public/resources?category=&owner=&scope=public|team&limit=`
- `GET /api/public/resources/<slug>`: metadata and file list
- `GET /api/public/resources/<slug>/text?file=<n>`: first 256 KB of a text file
- `GET /api/public/resources/<slug>/contents?file=<n>`: entries of a ZIP file

## Previews

The resource page picks a viewer per file type, not per category:

| Type                  | Viewer                                                        |
| --------------------- | ------------------------------------------------------------- |
| Images (incl. SVG)    | Gallery with thumbnails, keyboard navigation, zoom, transparency checkerboard |
| Audio                 | Player with cover art, waveform (files up to 20 MB), seeking, loop, volume |
| Video                 | Native player with poster (cover) and range-based seeking     |
| PDF                   | Inline browser PDF viewer                                     |
| Source code, text     | Syntax highlighting, line numbers, wrap and copy              |
| Markdown              | Rendered preview and source                                   |
| Fonts (TTF/OTF/WOFF/WOFF2) | Editable specimen, size slider, waterfall, glyph grid, family switcher |
| ZIP                   | File listing read from the central directory (no full download) |
| Word documents, other | File card with download                                       |

Multi-file resources get a file navigator. Image sets and font families use
their viewer's own navigation instead.

## Team area

- Dashboard with search, visibility/status filters and sorting
- Upload: pick or drag files and whole folders, live progress, cancel
- Edit: metadata, visibility, status, replace files (direct URLs keep
  working when file names stay the same), cover image
- Members: roles, disable, remove; invites valid for up to 7 days
- Audit log of sign-ins and every content or membership change
- Thumbnails: the uploader's browser renders a 640px WebP from the cover,
  the first image or a video frame. Missing ones are generated when an edit
  page is opened, or all at once from the dashboard
- Storage maintenance (audit page): finds and deletes files no resource
  references (abandoned uploads) that are older than 24 hours

## KV usage

The free plan allows 1,000 KV list and 1,000 write operations per day for
the whole Cloudflare account. This app keeps its usage low:

- Listings read one catalog document (`catalog:resources:v1`), not one key
  per resource. The catalog is rewritten on every resource change and
  rebuilt from the per-resource keys every 6 hours.
- Key lists for `resource:`, `user:` and `invite:` come from index keys
  (`__index:*`), rebuilt at most hourly.
- Download counts are batched per isolate and flushed at most once a
  minute per resource. Inline views and thumbnails never count.
