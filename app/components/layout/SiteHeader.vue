<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import SocialIcon from '~/components/ui/SocialIcon.vue'

const DISCORD_URL = 'https://discord.gg/SUvcrafTQm'

const navLinks = [
  { to: '/browse', label: 'Browse' },
  { to: '/about', label: 'About' },
  { to: '/contact', label: 'Contact' }
] as const

const { user, refresh } = useTeamSession()
const route = useRoute()
const scrolled = ref(false)
const menuOpen = ref(false)
const signingOut = ref(false)

const initial = computed(() => (user.value?.displayName || user.value?.username || '?').charAt(0).toUpperCase())

function onScroll(): void {
  scrolled.value = window.scrollY > 8
}

watch(() => route.fullPath, () => { menuOpen.value = false })
watch(menuOpen, (open) => {
  if (import.meta.client) document.documentElement.classList.toggle('menu-open', open)
})

onMounted(() => {
  onScroll()
  window.addEventListener('scroll', onScroll, { passive: true })
})
onBeforeUnmount(() => {
  window.removeEventListener('scroll', onScroll)
  document.documentElement.classList.remove('menu-open')
})

async function signOut(): Promise<void> {
  if (signingOut.value) return
  signingOut.value = true
  try {
    await $fetch('/api/auth/logout', { method: 'POST' })
  } catch {
    // Signing out is best effort; the session check below decides what to show.
  }
  await refresh()
  signingOut.value = false
  await navigateTo('/', { replace: true })
}
</script>

<template>
  <header class="header" :class="{ 'header--scrolled': scrolled, 'header--open': menuOpen }">
    <nav class="header__nav" aria-label="Primary">
      <NuxtLink to="/" class="brand" aria-label="Yannosay Resources, home">
        <img src="/assets/images/logo/yp_logo_default.png" alt="" class="brand__mark" width="32" height="32" decoding="async">
        <span class="brand__name">Resources</span>
      </NuxtLink>

      <div class="header__links">
        <NuxtLink
          v-for="link in navLinks"
          :key="link.to"
          :to="link.to"
          class="header__link"
          active-class="header__link--active"
        >{{ link.label }}</NuxtLink>
      </div>

      <div class="header__actions">
        <a :href="DISCORD_URL" target="_blank" rel="noopener noreferrer" class="header__icon" aria-label="Discord">
          <SocialIcon name="discord" />
        </a>
        <template v-if="user">
          <NuxtLink to="/admin" class="header__team">Team</NuxtLink>
          <NuxtLink :to="`/u/${user.username}`" class="avatar" :aria-label="`Your profile, ${user.displayName}`">
            <img v-if="user.avatarUrl" :src="user.avatarUrl" alt="" decoding="async">
            <span v-else aria-hidden="true">{{ initial }}</span>
          </NuxtLink>
        </template>
        <NuxtLink v-else to="/admin/login" class="header__signin">Sign in</NuxtLink>
        <button
          type="button"
          class="header__toggle"
          :aria-expanded="menuOpen ? 'true' : 'false'"
          aria-controls="mobile-menu"
          :aria-label="menuOpen ? 'Close menu' : 'Open menu'"
          @click="menuOpen = !menuOpen"
        >
          <span class="header__toggle-bar" aria-hidden="true" />
          <span class="header__toggle-bar" aria-hidden="true" />
        </button>
      </div>
    </nav>
  </header>

  <Transition name="menu">
    <div v-if="menuOpen" id="mobile-menu" class="menu">
      <nav class="menu__nav" aria-label="Mobile">
        <NuxtLink
          v-for="(link, i) in navLinks"
          :key="link.to"
          :to="link.to"
          class="menu__link"
          active-class="menu__link--active"
          :style="{ transitionDelay: `${60 + i * 35}ms` }"
        >
          <span class="menu__num">{{ String(i + 1).padStart(2, '0') }}</span>
          {{ link.label }}
        </NuxtLink>
        <template v-if="user">
          <NuxtLink to="/admin" class="menu__link"><span class="menu__num">{{ String(navLinks.length + 1).padStart(2, '0') }}</span>Team</NuxtLink>
          <NuxtLink :to="`/u/${user.username}`" class="menu__link"><span class="menu__num">{{ String(navLinks.length + 2).padStart(2, '0') }}</span>Profile</NuxtLink>
        </template>
        <NuxtLink v-else to="/admin/login" class="menu__link"><span class="menu__num">{{ String(navLinks.length + 1).padStart(2, '0') }}</span>Sign in</NuxtLink>
      </nav>
      <button v-if="user" type="button" class="menu__signout" :disabled="signingOut" @click="signOut">Sign out</button>
    </div>
  </Transition>
</template>

<style lang="scss" scoped>
.header {
  position: fixed;
  top: 0;
  z-index: 60;
  width: 100%;
  border-bottom: 1px solid transparent;
  transition: background-color 0.3s var(--ease), border-color 0.3s var(--ease);

  &--scrolled,
  &--open {
    background-color: rgba(10, 10, 11, 0.86);
    border-bottom-color: var(--line);
    backdrop-filter: blur(14px);
    -webkit-backdrop-filter: blur(14px);
  }
}

.header__nav {
  display: grid;
  grid-template-columns: 1fr auto 1fr;
  align-items: center;
  gap: 1.5rem;
  max-width: var(--container);
  height: var(--header-h);
  margin: 0 auto;
  padding: 0 var(--gutter);

  @media (max-width: 820px) {
    grid-template-columns: 1fr auto;
  }
}

.brand {
  display: inline-flex;
  align-items: center;
  gap: 0.6rem;
  justify-self: start;
  color: var(--fg);

  &__mark {
    width: auto;
    height: 1.5rem;
  }

  &__name {
    font-size: 0.82rem;
    font-weight: 400;
    letter-spacing: -0.01em;
  }
}

.header__links {
  display: flex;
  align-items: center;
  gap: 1.75rem;

  @media (max-width: 820px) { display: none; }
}

.header__link {
  position: relative;
  padding: 0.4rem 0;
  font-size: 0.68rem;
  letter-spacing: 0.02em;
  color: var(--fg-muted);
  transition: color 0.2s var(--ease);

  &::after {
    content: '';
    position: absolute;
    right: 0;
    bottom: 0;
    left: 0;
    height: 1px;
    background: var(--fg);
    transform: scaleX(0);
    transform-origin: left;
    transition: transform 0.35s var(--ease-out);
  }

  &:hover { color: var(--fg); }

  &--active {
    color: var(--fg);

    &::after { transform: scaleX(1); }
  }
}

.header__actions {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 0.5rem;
}

.header__icon {
  width: 40px;
  height: 40px;
  padding: 11px;
  color: var(--fg-muted);
  transition: color 0.2s var(--ease);

  &:hover { color: var(--fg); }

  @media (max-width: 480px) { display: none; }
}

.header__team {
  padding: 0 0.5rem;
  font-size: 0.68rem;
  color: var(--fg-muted);
  transition: color 0.2s var(--ease);

  &:hover { color: var(--fg); }

  @media (max-width: 820px) { display: none; }
}

.header__signin {
  padding: 0.6rem 1.1rem;
  font-size: 0.6rem;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--fg);
  border: 1px solid var(--line-strong);
  border-radius: 999px;
  transition: border-color 0.2s var(--ease);

  &:hover { border-color: var(--fg); }

  @media (max-width: 820px) { display: none; }
}

.avatar {
  display: grid;
  place-items: center;
  width: 2rem;
  height: 2rem;
  overflow: hidden;
  font-size: 0.72rem;
  font-weight: 500;
  color: var(--fg);
  background: var(--surface-2);
  border: 1px solid var(--line-strong);
  border-radius: 50%;

  img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  @media (max-width: 820px) { display: none; }
}

.header__toggle {
  display: none;
  flex-direction: column;
  justify-content: center;
  gap: 6px;
  width: 40px;
  height: 40px;
  padding: 0 10px;
  background: transparent;
  border: 0;
  cursor: pointer;

  @media (max-width: 820px) { display: flex; }
}

.header__toggle-bar {
  display: block;
  width: 100%;
  height: 1.5px;
  background: var(--fg);
  border-radius: 2px;
  transition: transform 0.35s var(--ease-out);
}

.header--open .header__toggle-bar {
  &:first-child { transform: translateY(3.75px) rotate(45deg); }
  &:last-child { transform: translateY(-3.75px) rotate(-45deg); }
}

.menu {
  position: fixed;
  inset: 0;
  z-index: 55;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  padding: calc(var(--header-h) + 2rem) var(--gutter) 2rem;
  overflow-y: auto;
  background: var(--bg);

  &__nav {
    display: flex;
    flex-direction: column;
  }

  &__link {
    display: flex;
    align-items: baseline;
    gap: 1rem;
    padding: 0.9rem 0;
    font-size: clamp(1.4rem, 6vw, 2rem);
    font-weight: 400;
    letter-spacing: -0.03em;
    color: var(--fg-muted);
    border-bottom: 1px solid var(--line);
    transition: opacity 0.45s var(--ease-out), transform 0.45s var(--ease-out), color 0.2s;

    &--active { color: var(--fg); }
  }

  &__num {
    font-size: 0.6rem;
    letter-spacing: 0.15em;
    color: var(--fg-dim);
  }

  &__signout {
    align-self: flex-start;
    margin-top: 2rem;
    padding: 0;
    font-family: inherit;
    font-size: 0.75rem;
    color: var(--fg-muted);
    background: none;
    border: 0;
    cursor: pointer;
  }
}

.menu-enter-active,
.menu-leave-active { transition: opacity 0.3s var(--ease); }
.menu-enter-from,
.menu-leave-to { opacity: 0; }
.menu-enter-from .menu__link {
  opacity: 0;
  transform: translateY(12px);
}
</style>
