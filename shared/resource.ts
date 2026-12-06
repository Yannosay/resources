export type ResourceCategory =
  | 'images'
  | 'audio'
  | 'sfx'
  | 'video'
  | 'code'
  | 'templates'
  | 'documents'
  | 'fonts'
  | 'archives'
  | 'other'

export type ResourceVisibility = 'general' | 'intern' | 'closed'
export type ResourceStatus = 'draft' | 'published' | 'archived'

export const RESOURCE_CATEGORIES: readonly ResourceCategory[] = [
  'images', 'audio', 'sfx', 'video', 'code', 'templates',
  'documents', 'fonts', 'archives', 'other'
]

export const RESOURCE_VISIBILITIES: readonly ResourceVisibility[] = ['general', 'intern', 'closed']
export const RESOURCE_STATUSES: readonly ResourceStatus[] = ['draft', 'published', 'archived']

export const RESOURCE_LICENSES: readonly string[] = [
  'CC0 1.0',
  'CC BY 4.0',
  'CC BY-SA 4.0',
  'CC BY-NC 4.0',
  'CC BY-ND 4.0',
  'MIT',
  'Apache-2.0',
  'GPL-3.0',
  'AGPL-3.0',
  'Proprietary',
  'All Rights Reserved'
]

export interface ResourceFieldDef {
  key: string
  label: string
  type?: 'text' | 'textarea' | 'url' | 'number' | 'select'
  kind?: 'text' | 'textarea' | 'url' | 'number' | 'hex-color' | 'language' | 'select'
  placeholder?: string
  hint?: string
  required?: boolean
  options?: ReadonlyArray<{ value: string; label: string }>
  /** Regular expression (source) the trimmed value must match. */
  pattern?: string
  /** Shown when the value does not match `pattern`. */
  patternHint?: string
  min?: number
  max?: number
  maxLength?: number
}

export type UploadKind = 'single-file' | 'multi-file' | 'folder' | 'folder-or-file'

export interface CategoryUploadConfig {
  kind: UploadKind
  accept: readonly string[]
  cover: boolean
  supportsVariants: boolean
  minFiles: number
  maxFiles: number
  hint: string
  variantLabel?: string
}

/** Example values shown as placeholders in the upload and edit forms. */
export interface CategoryExamples {
  title: string
  description: string
  tags: string
  attribution: string
}

export interface CategoryDef {
  label: string
  description: string
  mark: string
  hint: string
  fields: readonly ResourceFieldDef[]
  upload: CategoryUploadConfig
  examples: CategoryExamples
}

export const CATEGORY_DEFS: Record<ResourceCategory, CategoryDef> = {
  images: {
    label: 'Images',
    description: 'Illustrations, photography, textures, graphics',
    mark: 'image',
    hint: 'Add one or more image files. The first image becomes the cover.',
    fields: [
      { key: 'dimensions', label: 'Dimensions', type: 'text', placeholder: '1920x1080', pattern: '^\\d{1,5}\\s*[x×]\\s*\\d{1,5}$', patternHint: 'Use width x height, e.g. 1920x1080' },
      {
        key: 'colorSpace', label: 'Color space', type: 'select', options: [
          { value: 'srgb', label: 'sRGB' },
          { value: 'display-p3', label: 'Display P3' },
          { value: 'adobe-rgb', label: 'Adobe RGB' },
          { value: 'cmyk', label: 'CMYK' }
        ]
      },
      { key: 'altText', label: 'Alt text', type: 'text', required: true, maxLength: 250, placeholder: 'A starry night sky above dark hills', hint: 'Describes the image for screen readers and when it cannot load.' }
    ],
    examples: {
      title: 'Night sky texture pack',
      description: 'Seamless 4K textures of a clear night sky, for backgrounds and skyboxes.',
      tags: 'texture, sky, background',
      attribution: 'Photo by …'
    },
    upload: {
      kind: 'multi-file',
      accept: ['.png', '.jpg', '.jpeg', '.webp', '.avif', '.gif', '.svg'],
      cover: false,
      supportsVariants: true,
      minFiles: 1,
      maxFiles: 24,
      hint: 'PNG, JPG, WebP, AVIF, GIF, SVG',
      variantLabel: 'image'
    }
  },
  audio: {
    label: 'Music',
    description: 'Full tracks, loops, ambient, scores',
    mark: 'audio',
    hint: 'Upload one audio file, optionally add a cover image.',
    fields: [
      { key: 'duration', label: 'Duration', type: 'text', placeholder: '2:45', pattern: '^(\\d{1,2}:)?\\d{1,2}:\\d{2}$', patternHint: 'Use m:ss or h:mm:ss, e.g. 2:45' },
      { key: 'bpm', label: 'BPM', type: 'number', placeholder: '120', min: 20, max: 400 },
      { key: 'keySignature', label: 'Key', type: 'text', placeholder: 'A minor' },
      { key: 'instrumentation', label: 'Instrumentation', type: 'text', placeholder: 'Strings, piano, drums' },
      {
        key: 'mood', label: 'Mood', type: 'select', options: [
          { value: 'calm', label: 'Calm' },
          { value: 'energetic', label: 'Energetic' },
          { value: 'dark', label: 'Dark' },
          { value: 'uplifting', label: 'Uplifting' },
          { value: 'neutral', label: 'Neutral' }
        ]
      }
    ],
    examples: {
      title: 'Orchestral Jump',
      description: 'A short orchestral sting for level transitions.',
      tags: 'orchestral, cinematic, sting',
      attribution: 'Composed by …'
    },
    upload: {
      kind: 'single-file',
      accept: ['.mp3', '.wav', '.ogg', '.flac', '.m4a', '.aac'],
      cover: true,
      supportsVariants: false,
      minFiles: 1,
      maxFiles: 1,
      hint: 'MP3, WAV, OGG, FLAC, M4A, AAC'
    }
  },
  sfx: {
    label: 'Sound Effects',
    description: 'Impacts, foley, UI sounds, ambience',
    mark: 'audio',
    hint: 'Upload one sound effect, optionally add a cover image.',
    fields: [
      { key: 'duration', label: 'Duration', type: 'text', placeholder: '0:03', pattern: '^(\\d{1,2}:)?\\d{1,2}:\\d{2}$', patternHint: 'Use m:ss or h:mm:ss, e.g. 2:45' },
      {
        key: 'sfxType', label: 'Effect type', type: 'select', required: true, options: [
          { value: 'impact', label: 'Impact' },
          { value: 'foley', label: 'Foley' },
          { value: 'ui', label: 'UI' },
          { value: 'ambience', label: 'Ambience' },
          { value: 'whoosh', label: 'Whoosh' },
          { value: 'texture', label: 'Texture' }
        ]
      },
      { key: 'loopable', label: 'Loopable', type: 'select', options: [{ value: 'yes', label: 'Yes' }, { value: 'no', label: 'No' }] },
      { key: 'source', label: 'Source', type: 'text', placeholder: 'Field recording' }
    ],
    examples: {
      title: 'UI click set',
      description: 'Twelve soft interface clicks, normalised and trimmed.',
      tags: 'ui, click, interface',
      attribution: 'Recorded by …'
    },
    upload: {
      kind: 'single-file',
      accept: ['.mp3', '.wav', '.ogg', '.flac', '.m4a', '.aac'],
      cover: true,
      supportsVariants: false,
      minFiles: 1,
      maxFiles: 1,
      hint: 'MP3, WAV, OGG, FLAC, M4A, AAC'
    }
  },
  video: {
    label: 'Video',
    description: 'Clips, animations, screen recordings',
    mark: 'video',
    hint: 'Upload one video file, optionally add a poster frame.',
    fields: [
      { key: 'duration', label: 'Duration', type: 'text', placeholder: '0:42', pattern: '^(\\d{1,2}:)?\\d{1,2}:\\d{2}$', patternHint: 'Use m:ss or h:mm:ss, e.g. 2:45' },
      { key: 'resolution', label: 'Resolution', type: 'text', placeholder: '1920x1080', pattern: '^\\d{1,5}\\s*[x×]\\s*\\d{1,5}$', patternHint: 'Use width x height, e.g. 1920x1080' },
      { key: 'frameRate', label: 'Frame rate', type: 'number', placeholder: '30', min: 1, max: 1000 },
      { key: 'codec', label: 'Codec', type: 'text', placeholder: 'H.264' }
    ],
    examples: {
      title: 'Logo reveal',
      description: 'A five-second logo animation with alpha, rendered at 60 fps.',
      tags: 'intro, logo, animation',
      attribution: 'Animated by …'
    },
    upload: {
      kind: 'single-file',
      accept: ['.mp4', '.webm', '.mov', '.mkv'],
      cover: true,
      supportsVariants: false,
      minFiles: 1,
      maxFiles: 1,
      hint: 'MP4, WebM, MOV, MKV'
    }
  },
  code: {
    label: 'Code',
    description: 'Source trees, scripts, snippets, SDKs',
    mark: 'code',
    hint: 'Drop a single file, multiple files, or a whole folder.',
    fields: [
      { key: 'language', label: 'Language', type: 'text', required: true, placeholder: 'TypeScript', maxLength: 60 },
      { key: 'framework', label: 'Framework', type: 'text', placeholder: 'Vue 3' },
      { key: 'entrypoint', label: 'Entry point', type: 'text', placeholder: 'src/main.ts' },
      { key: 'buildCommand', label: 'Build command', type: 'text', placeholder: 'pnpm build' }
    ],
    examples: {
      title: 'Sinth form helpers',
      description: 'Validation and submission helpers for Sinth forms.',
      tags: 'typescript, forms, utility',
      attribution: 'Originally written by …'
    },
    upload: {
      kind: 'folder-or-file',
      // A project folder contains docs, assets and config next to source
      // files, so any file type is accepted here.
      accept: ['*'],
      cover: true,
      supportsVariants: false,
      minFiles: 1,
      maxFiles: 2000,
      hint: 'Source files, a whole project folder, or a .zip bundle'
    }
  },
  templates: {
    label: 'Templates',
    description: 'Starter kits, boilerplates, presets',
    mark: 'template',
    hint: 'Drop a .zip, a folder, or a single template file.',
    fields: [
      { key: 'target', label: 'Target', type: 'text', required: true, placeholder: 'Nuxt 4', hint: 'What the template is for: framework, tool or platform.', maxLength: 80 },
      { key: 'kind', label: 'Template type', type: 'text', placeholder: 'Starter' },
      { key: 'setupCommand', label: 'Setup command', type: 'text', placeholder: 'pnpm install' }
    ],
    examples: {
      title: 'Nuxt landing starter',
      description: 'A minimal Nuxt 4 landing page with the Yannosay design tokens.',
      tags: 'nuxt, starter, landing',
      attribution: 'Based on …'
    },
    upload: {
      kind: 'folder-or-file',
      accept: ['*'],
      cover: true,
      supportsVariants: false,
      minFiles: 1,
      maxFiles: 2000,
      hint: 'A template folder or an archive (ZIP, TAR, TGZ)'
    }
  },
  documents: {
    label: 'Documents',
    description: 'PDFs, guides, specifications, briefs',
    mark: 'document',
    hint: 'Upload one or more documents.',
    fields: [
      { key: 'pages', label: 'Pages', type: 'number', placeholder: '24', min: 1, max: 100000 },
      { key: 'revision', label: 'Revision', type: 'text', placeholder: 'v1.2' },
      { key: 'audience', label: 'Audience', type: 'text', placeholder: 'Internal' }
    ],
    examples: {
      title: 'Brand guidelines',
      description: 'Logo usage, colours and typography for Yannosay projects.',
      tags: 'brand, guidelines, pdf',
      attribution: 'Written by …'
    },
    upload: {
      kind: 'multi-file',
      accept: ['.pdf', '.doc', '.docx', '.odt', '.rtf', '.txt', '.md'],
      cover: true,
      supportsVariants: true,
      minFiles: 1,
      maxFiles: 12,
      hint: 'PDF, DOC, DOCX, ODT, RTF, TXT, MD',
      variantLabel: 'document'
    }
  },
  fonts: {
    label: 'Fonts',
    description: 'Typefaces, families, variable fonts',
    mark: 'font',
    hint: 'Drop font files or a folder containing a full family.',
    fields: [
      { key: 'family', label: 'Family name', type: 'text', required: true, placeholder: 'Unbounded', maxLength: 80 },
      { key: 'weights', label: 'Weights included', type: 'text', placeholder: '300, 400, 500, 700' },
      { key: 'style', label: 'Style', type: 'text', placeholder: 'Normal, Italic' },
      { key: 'sampleText', label: 'Sample text', type: 'text', placeholder: 'The quick brown fox' },
      {
        key: 'variable', label: 'Variable font', type: 'select', options: [
          { value: 'yes', label: 'Yes' },
          { value: 'no', label: 'No' }
        ]
      }
    ],
    examples: {
      title: 'Unbounded',
      description: 'A wide geometric display family, nine weights.',
      tags: 'display, geometric, variable',
      attribution: 'Designed by …'
    },
    upload: {
      kind: 'folder-or-file',
      accept: ['.ttf', '.otf', '.woff', '.woff2', '.eot', '.zip', '.txt', '.md', '.pdf'],
      cover: true,
      supportsVariants: false,
      minFiles: 1,
      maxFiles: 64,
      hint: 'TTF, OTF, WOFF, WOFF2: single files, a family folder (licence files allowed), or a .zip'
    }
  },
  archives: {
    label: 'Archives',
    description: 'Bundles, backup packs, raw assets',
    mark: 'archive',
    hint: 'Upload a single archive file.',
    fields: [
      { key: 'contents', label: 'Contents summary', type: 'text', required: true, placeholder: 'PSD sources + exports', maxLength: 200 },
      { key: 'compression', label: 'Compression', type: 'text', placeholder: 'ZIP' }
    ],
    examples: {
      title: 'Project source bundle',
      description: 'Original project files and exports for the 2026 trailer.',
      tags: 'source, bundle, project',
      attribution: 'Contains work by …'
    },
    upload: {
      kind: 'single-file',
      accept: ['.zip', '.tar', '.gz', '.tgz', '.7z', '.rar'],
      cover: true,
      supportsVariants: false,
      minFiles: 1,
      maxFiles: 1,
      hint: 'ZIP, TAR, GZ, TGZ, 7Z, RAR'
    }
  },
  other: {
    label: 'Other',
    description: 'Anything that does not fit another category',
    mark: 'other',
    hint: 'Upload any file.',
    fields: [
      { key: 'contents', label: 'Contents', type: 'text', required: true, placeholder: 'What the file is', maxLength: 200 }
    ],
    examples: {
      title: 'Resource name',
      description: 'What it is and what it is for.',
      tags: 'tag, another tag',
      attribution: 'Credit, if required'
    },
    upload: {
      kind: 'single-file',
      accept: ['*'],
      cover: true,
      supportsVariants: false,
      minFiles: 1,
      maxFiles: 1,
      hint: 'Any file type'
    }
  }
}

/**
 * Legacy records used other visibility names. Anything unrecognised is
 * treated as `closed` so a malformed record can never become public.
 */
export function normalizeVisibility(value: unknown): ResourceVisibility {
  if (value === 'general' || value === 'public') return 'general'
  if (value === 'intern' || value === 'unlisted' || value === 'internal') return 'intern'
  return 'closed'
}

/** How a single file is presented in the viewer. */
export type FileKind =
  | 'image' | 'audio' | 'video' | 'pdf' | 'text' | 'markdown'
  | 'font' | 'archive' | 'document' | 'binary'

interface FileTypeDef { mime: string; kind: FileKind; language?: string }

/**
 * Server-side source of truth for content types. Uploaded files are typed by
 * extension from this table, never by the browser-supplied MIME type.
 */
export const FILE_TYPES: Readonly<Record<string, FileTypeDef>> = {
  png: { mime: 'image/png', kind: 'image' },
  jpg: { mime: 'image/jpeg', kind: 'image' },
  jpeg: { mime: 'image/jpeg', kind: 'image' },
  webp: { mime: 'image/webp', kind: 'image' },
  avif: { mime: 'image/avif', kind: 'image' },
  gif: { mime: 'image/gif', kind: 'image' },
  svg: { mime: 'image/svg+xml', kind: 'image' },
  ico: { mime: 'image/x-icon', kind: 'image' },

  mp3: { mime: 'audio/mpeg', kind: 'audio' },
  wav: { mime: 'audio/wav', kind: 'audio' },
  ogg: { mime: 'audio/ogg', kind: 'audio' },
  oga: { mime: 'audio/ogg', kind: 'audio' },
  flac: { mime: 'audio/flac', kind: 'audio' },
  m4a: { mime: 'audio/mp4', kind: 'audio' },
  aac: { mime: 'audio/aac', kind: 'audio' },
  opus: { mime: 'audio/ogg', kind: 'audio' },

  mp4: { mime: 'video/mp4', kind: 'video' },
  m4v: { mime: 'video/mp4', kind: 'video' },
  webm: { mime: 'video/webm', kind: 'video' },
  mov: { mime: 'video/quicktime', kind: 'video' },
  mkv: { mime: 'video/x-matroska', kind: 'video' },
  ogv: { mime: 'video/ogg', kind: 'video' },

  pdf: { mime: 'application/pdf', kind: 'pdf' },
  md: { mime: 'text/markdown; charset=utf-8', kind: 'markdown', language: 'markdown' },
  markdown: { mime: 'text/markdown; charset=utf-8', kind: 'markdown', language: 'markdown' },
  txt: { mime: 'text/plain; charset=utf-8', kind: 'text', language: 'plaintext' },
  doc: { mime: 'application/msword', kind: 'document' },
  docx: { mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', kind: 'document' },
  odt: { mime: 'application/vnd.oasis.opendocument.text', kind: 'document' },
  rtf: { mime: 'application/rtf', kind: 'document' },

  ttf: { mime: 'font/ttf', kind: 'font' },
  otf: { mime: 'font/otf', kind: 'font' },
  woff: { mime: 'font/woff', kind: 'font' },
  woff2: { mime: 'font/woff2', kind: 'font' },
  eot: { mime: 'application/vnd.ms-fontobject', kind: 'binary' },

  zip: { mime: 'application/zip', kind: 'archive' },
  tar: { mime: 'application/x-tar', kind: 'archive' },
  gz: { mime: 'application/gzip', kind: 'archive' },
  tgz: { mime: 'application/gzip', kind: 'archive' },
  '7z': { mime: 'application/x-7z-compressed', kind: 'archive' },
  rar: { mime: 'application/vnd.rar', kind: 'archive' },

  // Source code is always served as text/plain so it can never execute.
  ts: { mime: 'text/plain; charset=utf-8', kind: 'text', language: 'typescript' },
  tsx: { mime: 'text/plain; charset=utf-8', kind: 'text', language: 'typescript' },
  js: { mime: 'text/plain; charset=utf-8', kind: 'text', language: 'javascript' },
  jsx: { mime: 'text/plain; charset=utf-8', kind: 'text', language: 'javascript' },
  mjs: { mime: 'text/plain; charset=utf-8', kind: 'text', language: 'javascript' },
  cjs: { mime: 'text/plain; charset=utf-8', kind: 'text', language: 'javascript' },
  vue: { mime: 'text/plain; charset=utf-8', kind: 'text', language: 'xml' },
  rs: { mime: 'text/plain; charset=utf-8', kind: 'text', language: 'rust' },
  py: { mime: 'text/plain; charset=utf-8', kind: 'text', language: 'python' },
  go: { mime: 'text/plain; charset=utf-8', kind: 'text', language: 'go' },
  java: { mime: 'text/plain; charset=utf-8', kind: 'text', language: 'java' },
  kt: { mime: 'text/plain; charset=utf-8', kind: 'text', language: 'kotlin' },
  cs: { mime: 'text/plain; charset=utf-8', kind: 'text', language: 'csharp' },
  cpp: { mime: 'text/plain; charset=utf-8', kind: 'text', language: 'cpp' },
  c: { mime: 'text/plain; charset=utf-8', kind: 'text', language: 'c' },
  h: { mime: 'text/plain; charset=utf-8', kind: 'text', language: 'c' },
  rb: { mime: 'text/plain; charset=utf-8', kind: 'text', language: 'ruby' },
  php: { mime: 'text/plain; charset=utf-8', kind: 'text', language: 'php' },
  swift: { mime: 'text/plain; charset=utf-8', kind: 'text', language: 'swift' },
  sh: { mime: 'text/plain; charset=utf-8', kind: 'text', language: 'bash' },
  ps1: { mime: 'text/plain; charset=utf-8', kind: 'text', language: 'powershell' },
  sql: { mime: 'text/plain; charset=utf-8', kind: 'text', language: 'sql' },
  json: { mime: 'application/json; charset=utf-8', kind: 'text', language: 'json' },
  toml: { mime: 'text/plain; charset=utf-8', kind: 'text', language: 'ini' },
  yaml: { mime: 'text/plain; charset=utf-8', kind: 'text', language: 'yaml' },
  yml: { mime: 'text/plain; charset=utf-8', kind: 'text', language: 'yaml' },
  css: { mime: 'text/plain; charset=utf-8', kind: 'text', language: 'css' },
  scss: { mime: 'text/plain; charset=utf-8', kind: 'text', language: 'scss' },
  html: { mime: 'text/plain; charset=utf-8', kind: 'text', language: 'xml' },
  xml: { mime: 'text/plain; charset=utf-8', kind: 'text', language: 'xml' },
  csv: { mime: 'text/plain; charset=utf-8', kind: 'text', language: 'plaintext' },
  ini: { mime: 'text/plain; charset=utf-8', kind: 'text', language: 'ini' },
  env: { mime: 'text/plain; charset=utf-8', kind: 'text', language: 'ini' },
  gitignore: { mime: 'text/plain; charset=utf-8', kind: 'text', language: 'plaintext' },
  lock: { mime: 'text/plain; charset=utf-8', kind: 'text', language: 'plaintext' }
}

export function extensionOfName(name: string): string {
  const base = name.split(/[\\/]/).pop() ?? name
  const m = /\.([A-Za-z0-9]{1,12})$/.exec(base)
  if (m?.[1]) return m[1].toLowerCase()
  // Dotfiles such as ".gitignore" have the whole name as their "extension".
  if (base.startsWith('.') && base.length > 1) return base.slice(1).toLowerCase()
  return ''
}

export function fileTypeFor(name: string): FileTypeDef {
  return FILE_TYPES[extensionOfName(name)] ?? { mime: 'application/octet-stream', kind: 'binary' }
}

/** Kind for a file, falling back to a stored MIME type for legacy records. */
export function fileKindFor(name: string, mime?: string): FileKind {
  const byName = fileTypeFor(name)
  if (byName.kind !== 'binary' || !mime) return byName.kind
  if (mime.startsWith('image/')) return 'image'
  if (mime.startsWith('audio/')) return 'audio'
  if (mime.startsWith('video/')) return 'video'
  if (mime === 'application/pdf') return 'pdf'
  if (mime.startsWith('font/')) return 'font'
  return 'binary'
}

/** A file as exposed to the browser. Storage keys never leave the server. */
export interface PublicResourceFile {
  index: number
  path: string
  name: string
  size: number
  kind: FileKind
  language: string | null
  url: string
  downloadUrl: string
}

export interface PublicResourceDetail {
  slug: string
  title: string
  description: string
  category: ResourceCategory
  visibility: ResourceVisibility
  status: ResourceStatus
  license: string
  tags: string[]
  attribution: string
  metadata: Record<string, string | number>
  size: number
  downloads: number
  fileCount: number
  files: PublicResourceFile[]
  primaryUrl: string
  downloadUrl: string
  coverUrl: string | null
  thumbnailUrl: string | null
  ownerUsername: string
  ownerDisplayName: string
  ownerHasAvatar: boolean
  uploadedAt: string
  updatedAt: string
  publishedAt: string | null
  viewer: { canDownload: boolean; canEdit: boolean; isMember: boolean }
}

export interface PublicResourceSummary {
  slug: string
  title: string
  description: string
  category: ResourceCategory
  visibility: ResourceVisibility
  status: ResourceStatus
  size: number
  downloads: number
  fileCount: number
  tags: string[]
  thumbnailUrl: string | null
  ownerUsername: string
  ownerDisplayName: string
  uploadedAt: string
  publishedAt: string | null
}

/** Upload limits shared by the uploader UI and the server. */
export const UPLOAD_LIMITS = {
  /** Largest single file. Files above SINGLE_PUT_MAX_BYTES use R2 multipart upload. */
  MAX_FILE_BYTES: 5 * 1024 ** 3,
  MAX_RESOURCE_BYTES: 10 * 1024 ** 3,
  MAX_FILES: 2000,
  /** Cloudflare rejects request bodies over 100 MB, so a single PUT stays below that. */
  SINGLE_PUT_MAX_BYTES: 90 * 1024 ** 2,
  /** Multipart part size (R2 needs at least 5 MiB for every part but the last). */
  PART_BYTES: 32 * 1024 ** 2,
  MAX_COVER_BYTES: 10 * 1024 ** 2
} as const

/** Whether a file name is accepted by a category's upload rules. */
export function isAcceptedFile(category: ResourceCategory, name: string): boolean {
  const accept = CATEGORY_DEFS[category].upload.accept
  if (accept.includes('*')) return true
  const ext = extensionOfName(name)
  return ext !== '' && accept.includes(`.${ext}`)
}

export function isResourceCategory(value: unknown): value is ResourceCategory {
  return typeof value === 'string' && (RESOURCE_CATEGORIES as readonly string[]).includes(value)
}

export function isResourceVisibility(value: unknown): value is ResourceVisibility {
  return typeof value === 'string' && (RESOURCE_VISIBILITIES as readonly string[]).includes(value)
}

export function isResourceStatus(value: unknown): value is ResourceStatus {
  return typeof value === 'string' && (RESOURCE_STATUSES as readonly string[]).includes(value)
}

export function isResourceLicense(value: unknown): value is string {
  return typeof value === 'string' && (RESOURCE_LICENSES as readonly string[]).includes(value)
}
export const SLUG_MAX_LENGTH = 64
export const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

/**
 * Turn arbitrary text into a slug. While the user is typing (`final: false`)
 * one trailing hyphen is kept so "my " and "my-" can be continued into
 * "my-file"; the final form has no leading, trailing or repeated hyphens,
 * matching what the server accepts.
 */
export function slugify(input: string, options: { final?: boolean } = {}): string {
  let slug = input
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/ß/g, 'ss')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+/, '')
    .slice(0, SLUG_MAX_LENGTH)
  slug = slug.replace(/-{2,}/g, '-')
  if (options.final !== false) slug = slug.replace(/-+$/, '')
  return slug
}

/** Why a slug is not acceptable, or null when it is. */
export function slugProblem(slug: string): string | null {
  if (!slug) return 'Enter a slug.'
  if (slug.length > SLUG_MAX_LENGTH) return `At most ${SLUG_MAX_LENGTH} characters.`
  if (!SLUG_PATTERN.test(slug)) return 'Use lowercase letters, digits and single hyphens, not at the start or end.'
  return null
}

/* ------------------------------------------------------------------ */
/* Resource form validation, shared by the browser and the server      */
/* ------------------------------------------------------------------ */

export const TITLE_MAX_LENGTH = 200
export const DESCRIPTION_MAX_LENGTH = 2000
export const ATTRIBUTION_MAX_LENGTH = 1000
export const TAG_MAX_LENGTH = 40
export const TAG_MAX_COUNT = 20

export interface ResourceDraft {
  title: unknown
  description?: unknown
  visibility: unknown
  status: unknown
  license: unknown
  tags?: unknown
  attribution?: unknown
  metadata?: unknown
}

export type FieldErrors = Record<string, string>

/** Tags as the server stores them: trimmed, deduplicated case-insensitively, limited. */
export function parseTags(raw: unknown): string[] {
  const list = Array.isArray(raw) ? raw : typeof raw === 'string' ? raw.split(',') : []
  const seen = new Set<string>()
  const out: string[] = []
  for (const item of list) {
    if (typeof item !== 'string') continue
    const tag = item.replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim().slice(0, TAG_MAX_LENGTH)
    if (!tag || seen.has(tag.toLowerCase())) continue
    seen.add(tag.toLowerCase())
    out.push(tag)
    if (out.length >= TAG_MAX_COUNT) break
  }
  return out
}

/** Problem with one metadata value, or null. Empty optional values are fine. */
export function metadataFieldProblem(field: ResourceFieldDef, value: unknown): string | null {
  const text = value === undefined || value === null ? '' : String(value).trim()
  if (!text) return field.required ? `${field.label} is required.` : null
  const kind = field.kind ?? field.type ?? 'text'
  if (kind === 'number') {
    const n = Number(text)
    if (!Number.isFinite(n)) return `${field.label} must be a number.`
    if (field.min !== undefined && n < field.min) return `${field.label} must be at least ${field.min}.`
    if (field.max !== undefined && n > field.max) return `${field.label} must be at most ${field.max}.`
    return null
  }
  if (field.maxLength !== undefined && text.length > field.maxLength) return `${field.label} can be at most ${field.maxLength} characters.`
  if (kind === 'select' && !(field.options ?? []).some(o => o.value === text)) return `Pick one of the listed options for ${field.label}.`
  if (field.pattern && !new RegExp(field.pattern).test(text)) return field.patternHint ?? `${field.label} has an invalid format.`
  return null
}

/**
 * Validate the editable details of a resource. Returns an error message per
 * field (keys: title, description, visibility, status, license, tags,
 * attribution, metadata.<key>); an empty object means the draft is valid.
 */
export function validateResourceDraft(category: ResourceCategory, draft: ResourceDraft): FieldErrors {
  const errors: FieldErrors = {}
  const title = typeof draft.title === 'string' ? draft.title.trim() : ''
  if (!title) errors.title = 'Give the resource a title.'
  else if (title.length > TITLE_MAX_LENGTH) errors.title = `At most ${TITLE_MAX_LENGTH} characters.`

  const description = typeof draft.description === 'string' ? draft.description.trim() : ''
  if (description.length > DESCRIPTION_MAX_LENGTH) errors.description = `At most ${DESCRIPTION_MAX_LENGTH} characters.`

  const attribution = typeof draft.attribution === 'string' ? draft.attribution.trim() : ''
  if (attribution.length > ATTRIBUTION_MAX_LENGTH) errors.attribution = `At most ${ATTRIBUTION_MAX_LENGTH} characters.`
  if (!attribution && typeof draft.license === 'string' && LICENSES_REQUIRING_ATTRIBUTION.has(draft.license)) {
    errors.attribution = `${draft.license} requires attribution. Say who to credit.`
  }

  if (!isResourceVisibility(draft.visibility)) errors.visibility = 'Choose who can see this resource.'
  if (!isResourceStatus(draft.status)) errors.status = 'Choose a status.'
  if (!isResourceLicense(draft.license)) errors.license = 'Choose a license.'

  const rawTags = Array.isArray(draft.tags) ? draft.tags : typeof draft.tags === 'string' ? draft.tags.split(',') : []
  if (rawTags.filter(t => typeof t === 'string' && t.trim()).length > TAG_MAX_COUNT) errors.tags = `At most ${TAG_MAX_COUNT} tags.`
  else if (rawTags.some(t => typeof t === 'string' && t.trim().length > TAG_MAX_LENGTH)) errors.tags = `Tags can be at most ${TAG_MAX_LENGTH} characters.`

  const metadata = draft.metadata && typeof draft.metadata === 'object' && !Array.isArray(draft.metadata)
    ? draft.metadata as Record<string, unknown>
    : {}
  for (const field of CATEGORY_DEFS[category].fields) {
    const problem = metadataFieldProblem(field, metadata[field.key])
    if (problem) errors[`metadata.${field.key}`] = problem
  }
  return errors
}

/** Licenses whose terms require crediting the author. */
export const LICENSES_REQUIRING_ATTRIBUTION: ReadonlySet<string> = new Set([
  'CC BY 4.0', 'CC BY-SA 4.0', 'CC BY-NC 4.0', 'CC BY-ND 4.0'
])
