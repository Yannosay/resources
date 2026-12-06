import type { HLJSApi } from 'highlight.js'

let instance: Promise<HLJSApi> | null = null

/**
 * highlight.js core with only the languages this library serves. Loaded on
 * demand so pages without source code do not download it.
 */
export function loadHighlighter(): Promise<HLJSApi> {
  instance ??= (async () => {
    const { default: hljs } = await import('highlight.js/lib/core')
    const langs = await Promise.all([
      import('highlight.js/lib/languages/typescript'),
      import('highlight.js/lib/languages/javascript'),
      import('highlight.js/lib/languages/xml'),
      import('highlight.js/lib/languages/rust'),
      import('highlight.js/lib/languages/python'),
      import('highlight.js/lib/languages/go'),
      import('highlight.js/lib/languages/java'),
      import('highlight.js/lib/languages/kotlin'),
      import('highlight.js/lib/languages/csharp'),
      import('highlight.js/lib/languages/cpp'),
      import('highlight.js/lib/languages/c'),
      import('highlight.js/lib/languages/ruby'),
      import('highlight.js/lib/languages/php'),
      import('highlight.js/lib/languages/swift'),
      import('highlight.js/lib/languages/bash'),
      import('highlight.js/lib/languages/powershell'),
      import('highlight.js/lib/languages/sql'),
      import('highlight.js/lib/languages/json'),
      import('highlight.js/lib/languages/ini'),
      import('highlight.js/lib/languages/yaml'),
      import('highlight.js/lib/languages/css'),
      import('highlight.js/lib/languages/scss'),
      import('highlight.js/lib/languages/markdown'),
      import('highlight.js/lib/languages/plaintext')
    ])
    const names = ['typescript', 'javascript', 'xml', 'rust', 'python', 'go', 'java', 'kotlin', 'csharp', 'cpp', 'c',
      'ruby', 'php', 'swift', 'bash', 'powershell', 'sql', 'json', 'ini', 'yaml', 'css', 'scss', 'markdown', 'plaintext']
    langs.forEach((mod, i) => hljs.registerLanguage(names[i]!, mod.default))
    return hljs
  })()
  return instance
}

/** Highlight to HTML. highlight.js escapes the source; the output is safe to v-html. */
export async function highlight(code: string, language: string): Promise<string> {
  const hljs = await loadHighlighter()
  const lang = hljs.getLanguage(language) ? language : 'plaintext'
  return hljs.highlight(code, { language: lang, ignoreIllegals: true }).value
}

let markdown: Promise<(src: string) => string> | null = null

/**
 * Markdown to HTML with raw HTML disabled (it is escaped, not rendered) and
 * markdown-it's default link validation, which rejects javascript:, vbscript:
 * and file: URLs. Links open in a new tab without an opener reference.
 */
export function loadMarkdown(): Promise<(src: string) => string> {
  markdown ??= (async () => {
    const { default: MarkdownIt } = await import('markdown-it')
    const md = new MarkdownIt({ html: false, linkify: true, typographer: true })
    const defaultLinkOpen = md.renderer.rules.link_open
      ?? ((tokens, idx, options, _env, self) => self.renderToken(tokens, idx, options))
    md.renderer.rules.link_open = (tokens, idx, options, env, self) => {
      tokens[idx]!.attrSet('target', '_blank')
      tokens[idx]!.attrSet('rel', 'noopener noreferrer nofollow')
      return defaultLinkOpen(tokens, idx, options, env, self)
    }
    return (src: string) => md.render(src)
  })()
  return markdown
}
