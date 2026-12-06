<script setup lang="ts">
import SocialIcon, { type SocialId } from '~/components/ui/SocialIcon.vue'

const currentYear = new Date().getFullYear()

const links = [
  { label: 'Browse', to: '/browse' },
  { label: 'Terms', to: '/legal/terms' },
  { label: 'About', to: '/about' },
  { label: 'Privacy', to: '/legal/privacy' },
  { label: 'Contact', to: '/contact' },
  { label: 'Licensing', to: '/legal/license' },
  { label: 'Yannosay.com', href: 'https://yannosay.com' },
  { label: 'DMCA', to: '/legal/dmca' }
] as const

const socials: Array<{ id: SocialId; label: string; href: string }> = [
  { id: 'discord', label: 'Discord', href: 'https://discord.gg/SUvcrafTQm' },
  { id: 'github', label: 'GitHub', href: 'https://github.com/Yannosay' }
]
</script>

<template>
  <footer class="footer">
    <div class="container">
      <div class="footer__top">
        <div class="footer__brand">
          <a href="https://yannosay.com" class="footer__logo" aria-label="Yannosay Productions">
            <img src="/assets/images/logo/yp_logo_full.svg" alt="" width="2071" height="115" decoding="async" loading="lazy">
          </a>
          <p class="footer__policy">
            Free assets, made by people. Generative AI has no place in our art, music, video or writing.
            <a href="https://yannosay.com/ai" class="footer__inline">Read our AI policy</a>
          </p>
        </div>

        <ul class="footer__links" role="list">
          <li v-for="link in links" :key="link.label">
            <a v-if="'href' in link" :href="link.href" class="footer__link">{{ link.label }}</a>
            <NuxtLink v-else :to="link.to" class="footer__link">{{ link.label }}</NuxtLink>
          </li>
        </ul>
      </div>

      <div class="footer__bottom">
        <span>&copy; {{ currentYear }} Yannosay Productions</span>
        <div class="footer__socials">
          <a
            v-for="s in socials"
            :key="s.id"
            :href="s.href"
            target="_blank"
            rel="noopener noreferrer"
            class="footer__social"
            :aria-label="s.label"
          >
            <SocialIcon :name="s.id" />
          </a>
        </div>
      </div>
    </div>
  </footer>
</template>

<style lang="scss" scoped>
.footer {
  padding: 4rem 0 2rem;
  border-top: 1px solid var(--line);

  &__top {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    gap: 2.5rem;
  }

  &__logo {
    display: inline-block;

    img {
      display: block;
      width: min(18rem, 70vw);
      height: auto;
    }
  }

  &__policy {
    max-width: 40ch;
    margin-top: 1.25rem;
    font-size: 0.72rem;
    font-weight: 300;
    line-height: 1.8;
    color: var(--fg-muted);
  }

  &__inline {
    color: var(--fg);
    text-decoration: underline;
    text-underline-offset: 3px;
  }

  &__links {
    display: grid;
    grid-template-columns: repeat(2, auto);
    gap: 0.75rem 3rem;
    align-content: start;
    list-style: none;
  }

  &__link {
    font-size: 0.72rem;
    color: var(--fg-muted);
    transition: color 0.2s;

    &:hover { color: var(--fg); }
  }

  &__bottom {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 1rem;
    margin-top: 3.5rem;
    padding-top: 1.5rem;
    font-size: 0.64rem;
    color: var(--fg-dim);
    border-top: 1px solid var(--line);
  }

  &__socials {
    display: flex;
    gap: 0.25rem;
  }

  &__social {
    width: 36px;
    height: 36px;
    padding: 10px;
    color: var(--fg-dim);
    transition: color 0.2s;

    &:hover { color: var(--fg); }
  }
}
</style>
