export default defineNuxtConfig({
  css: ['~/assets/css/main.scss'],

  runtimeConfig: {
    bootstrapToken: '',
    public: {
      siteUrl: 'https://resources.yannosay.com',
      maxUploadBytes: 26214400
    }
  },

  routeRules: {
    '/': { prerender: false },
    '/about': { prerender: true },
    '/contact': { prerender: true },
    '/legal/**': { prerender: true },
    '/browse/**': { ssr: true },
    '/resource/**': { ssr: true },
    '/u/**': { ssr: true },
    '/admin/**': { ssr: false, headers: { 'x-robots-tag': 'noindex, nofollow' } },
    '/api/admin/**': { headers: { 'cache-control': 'no-store' } },
    '/api/auth/**': { headers: { 'cache-control': 'no-store' } },
    // Public API handlers set their own Cache-Control (public for anonymous
    // viewers, private for members); this is the fallback for errors.
    '/api/public/**': { headers: { 'cache-control': 'no-store' } }
  },

  app: {
    head: {
      titleTemplate: '%s | Yannosay Resources',
      htmlAttrs: { lang: 'en' },
      meta: [
        { charset: 'utf-8' },
        { name: 'viewport', content: 'width=device-width, initial-scale=1' },
        { name: 'theme-color', content: '#0a0a0b' },
        { name: 'description', content: 'Free resources published by Yannosay Productions.' },
        { property: 'og:site_name', content: 'Yannosay Resources' },
        { property: 'og:type', content: 'website' },
        // There is no default social image in public/; pages that have one
        // (resource pages with a thumbnail) set og:image themselves.
        { name: 'twitter:card', content: 'summary' }
      ],
      link: [
        // The only icon asset that exists in public/. The previous links
        // (/logo.png, /icon-192.png, /icon-512.png, /apple-touch-icon.png)
        // all returned 404.
        { rel: 'icon', type: 'image/png', href: '/assets/images/logo/logo.png' },
        { rel: 'apple-touch-icon', href: '/assets/images/logo/logo.png' },
        { rel: 'preload', as: 'font', type: 'font/woff2', href: '/fonts/Unbounded-VariableFont_wght.woff2', crossorigin: 'anonymous' },
        { rel: 'preload', as: 'font', type: 'font/woff2', href: '/fonts/DMSerifDisplay-Regular.woff2', crossorigin: 'anonymous' }
      ]
    }
  },

  nitro: {
    preset: 'cloudflare-pages',
    cloudflare: { nodeCompat: true }
  },

  compatibilityDate: '2026-05-30',

  components: false
})