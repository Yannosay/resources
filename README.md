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

    pnpm typecheck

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

The old `/api/public/resources/<slug>/download[?file=n][&inline=1]` URLs
redirect permanently to the URLs above, so existing embeds keep working.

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
