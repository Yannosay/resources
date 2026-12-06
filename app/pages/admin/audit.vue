<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'

definePageMeta({ layout: 'admin', middleware: 'admin-auth' })
useHead({ title: 'Audit log', meta: [{ name: 'robots', content: 'noindex, nofollow' }] })

interface AuditEntry {
  id: string
  at: string
  action: string
  actor: string | null
  target: string | null
  ip: string | null
  details: Record<string, unknown>
}

const { isAdmin } = useTeamSession()
const entries = ref<AuditEntry[]>([])
const cursor = ref<string | undefined>()
const loading = ref(false)
const failed = ref(false)
const filter = ref('')

const LABELS: Record<string, string> = {
  'auth.login': 'Signed in',
  'auth.password_changed': 'Changed password',
  'auth.signup': 'Created account',
  'resource.created': 'Created resource',
  'resource.updated': 'Edited resource',
  'resource.deleted': 'Deleted resource',
  'resource.files_replaced': 'Replaced files',
  'resource.cover_changed': 'Changed cover',
  'user.updated': 'Changed member',
  'user.deleted': 'Removed member',
  'invite.created': 'Created invite',
  'invite.revoked': 'Revoked invite'
}

async function load(more = false): Promise<void> {
  if (loading.value) return
  loading.value = true
  failed.value = false
  try {
    const page = await $fetch<{ entries: AuditEntry[]; cursor?: string }>('/api/admin/audit', {
      query: { limit: 50, cursor: more ? cursor.value : undefined }
    })
    entries.value = more ? [...entries.value, ...page.entries] : page.entries
    cursor.value = page.cursor
  } catch {
    failed.value = true
  } finally {
    loading.value = false
  }
}

const shown = computed(() => {
  const q = filter.value.trim().toLowerCase()
  if (!q) return entries.value
  return entries.value.filter(e => [e.action, LABELS[e.action], e.actor, e.target, JSON.stringify(e.details)]
    .filter(Boolean).join(' ').toLowerCase().includes(q))
})

function when(iso: string): string {
  const d = new Date(iso)
  return d.toLocaleString('en-GB', { year: 'numeric', month: 'short', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' })
}

function describe(details: Record<string, unknown>): string {
  return Object.entries(details)
    .map(([k, v]) => `${k}: ${Array.isArray(v) ? v.join(' → ') : typeof v === 'object' ? JSON.stringify(v) : String(v)}`)
    .join(' · ')
}

function targetLink(e: AuditEntry): string | null {
  if (!e.target) return null
  if (e.action.startsWith('resource.') && e.action !== 'resource.deleted') return `/admin/resource/${e.target}`
  if (e.action.startsWith('user.') && e.action !== 'user.deleted') return `/u/${e.target}`
  return null
}

onMounted(() => { void load() })
</script>

<template>
  <div class="audit">
    <header class="audit__head">
      <div>
        <h1 class="audit__title">Audit log</h1>
        <p class="audit__lede">Sign-ins, content changes and member administration, newest first.</p>
      </div>
      <input v-model="filter" type="search" class="audit__filter" placeholder="Filter loaded entries…" aria-label="Filter entries">
    </header>

    <p v-if="!isAdmin" class="audit__state">Only admins can view the audit log.</p>
    <p v-else-if="failed" class="audit__state audit__state--error">The audit log could not be loaded.</p>

    <div v-else class="audit__table-wrap">
      <table class="audit__table">
        <thead>
          <tr><th>Time</th><th>Who</th><th>Action</th><th>Target</th><th>Details</th></tr>
        </thead>
        <tbody>
          <tr v-for="e in shown" :key="e.id">
            <td class="mono nowrap">{{ when(e.at) }}</td>
            <td>
              <NuxtLink v-if="e.actor" :to="`/u/${e.actor}`" class="link">@{{ e.actor }}</NuxtLink>
              <span v-else class="dim">system</span>
            </td>
            <td class="nowrap"><span class="action" :class="`action--${e.action.split('.')[0]}`">{{ LABELS[e.action] ?? e.action }}</span></td>
            <td class="mono">
              <NuxtLink v-if="targetLink(e)" :to="targetLink(e)!" class="link">{{ e.target }}</NuxtLink>
              <span v-else>{{ e.target ?? '–' }}</span>
            </td>
            <td class="details">{{ describe(e.details) }}<span v-if="e.ip" class="dim"> · {{ e.ip }}</span></td>
          </tr>
          <tr v-if="!loading && shown.length === 0">
            <td colspan="5" class="audit__empty">No entries yet.</td>
          </tr>
        </tbody>
      </table>
    </div>

    <div class="audit__more">
      <button v-if="cursor" type="button" class="btn" :disabled="loading" @click="load(true)">{{ loading ? 'Loading…' : 'Load older entries' }}</button>
      <span v-else-if="loading" class="dim">Loading…</span>
    </div>
  </div>
</template>

<style scoped lang="scss">
.audit__head {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  justify-content: space-between;
  gap: 1rem;
  margin-bottom: 1.5rem;
}

.audit__title { font-size: 1.6rem; }
.audit__lede { margin-top: 0.3rem; font-size: 0.8rem; color: var(--fg-muted); }

.audit__filter {
  width: min(100%, 18rem);
  padding: 0.5rem 0.75rem;
  font-size: 0.78rem;
  background: var(--bg-elevated);
  border: 1px solid var(--line-strong);
  border-radius: var(--radius-sm);
}

.audit__state { color: var(--fg-muted); font-size: 0.85rem; }
.audit__state--error { color: var(--danger); }

.audit__table-wrap {
  overflow-x: auto;
  border: 1px solid var(--line);
  border-radius: var(--radius-lg);
}

.audit__table {
  width: 100%;
  border-collapse: collapse;
  font-size: 0.75rem;

  th {
    padding: 0.7rem 0.9rem;
    text-align: left;
    font-size: 0.62rem;
    font-weight: 500;
    letter-spacing: 0.1em;
    text-transform: uppercase;
    color: var(--fg-dim);
    background: var(--bg-elevated);
    border-bottom: 1px solid var(--line);
  }

  td {
    padding: 0.65rem 0.9rem;
    vertical-align: top;
    border-bottom: 1px solid var(--line);
  }

  tr:last-child td { border-bottom: 0; }
}

.audit__empty { text-align: center; color: var(--fg-muted); padding: 2rem !important; }
.audit__more { display: flex; justify-content: center; margin-top: 1.25rem; }

.mono { font-family: var(--font-mono); font-size: 0.7rem; }
.nowrap { white-space: nowrap; }
.dim { color: var(--fg-dim); }
.details { color: var(--fg-muted); min-width: 16rem; overflow-wrap: anywhere; }
.link { color: var(--fg); text-decoration: underline; text-decoration-color: var(--line-strong); text-underline-offset: 2px; }

.action {
  padding: 0.12rem 0.5rem;
  font-size: 0.66rem;
  border: 1px solid var(--line-strong);
  border-radius: 999px;

  &--auth { color: #93c5fd; }
  &--resource { color: var(--success); }
  &--user { color: var(--warning); }
  &--invite { color: #f9a8d4; }
}

.btn {
  padding: 0.5rem 1rem;
  font-size: 0.75rem;
  color: var(--fg);
  background: transparent;
  border: 1px solid var(--line-strong);
  border-radius: var(--radius-sm);
  cursor: pointer;

  &:disabled { opacity: 0.5; }
}
</style>
