<script setup lang="ts">
import { computed, ref } from 'vue'
import type { FieldErrors, ResourceCategory, ResourceFieldDef, ResourceStatus, ResourceVisibility } from '~~/shared/resource'
import {
  CATEGORY_DEFS,
  DESCRIPTION_MAX_LENGTH,
  LICENSES_REQUIRING_ATTRIBUTION,
  RESOURCE_LICENSES,
  TITLE_MAX_LENGTH,
  parseTags
} from '~~/shared/resource'

export interface ResourceDetails {
  title: string
  description: string
  /** Empty until chosen: whether a file is public is always a deliberate choice. */
  visibility: ResourceVisibility | ''
  status: ResourceStatus
  license: string
  tags: string
  attribution: string
  metadata: Record<string, string | number>
}

const props = defineProps<{
  category: ResourceCategory
  errors: FieldErrors
  /** Show every error, not only those of fields the user has left. */
  showAllErrors: boolean
  disabled?: boolean
}>()
const model = defineModel<ResourceDetails>({ required: true })

const def = computed(() => CATEGORY_DEFS[props.category])
const examples = computed(() => def.value.examples)
const touched = ref(new Set<string>())

function touch(key: string): void {
  if (!touched.value.has(key)) touched.value = new Set([...touched.value, key])
}

function errorFor(key: string): string | null {
  const message = props.errors[key]
  if (!message) return null
  return props.showAllErrors || touched.value.has(key) ? message : null
}

function update<K extends keyof ResourceDetails>(key: K, value: ResourceDetails[K]): void {
  model.value = { ...model.value, [key]: value }
}

function updateMeta(key: string, value: string): void {
  model.value = { ...model.value, metadata: { ...model.value.metadata, [key]: value } }
}

function metaValue(key: string): string {
  const v = model.value.metadata[key]
  return v === undefined || v === null ? '' : String(v)
}

const tagList = computed(() => parseTags(model.value.tags))
function removeTag(tag: string): void {
  update('tags', tagList.value.filter(t => t !== tag).join(', '))
}

const attributionRequired = computed(() => LICENSES_REQUIRING_ATTRIBUTION.has(model.value.license))

const visibilityOptions: Array<{ value: ResourceVisibility; label: string; hint: string }> = [
  { value: 'general', label: 'Public', hint: 'Listed publicly. Anyone can view and download it.' },
  { value: 'intern', label: 'Internal', hint: 'Page visible to the team only. The file stays reachable at its direct URL so company sites can embed it.' },
  { value: 'closed', label: 'Closed', hint: 'Only the owner and admins can see the page and the files.' }
]

const statusOptions: Array<{ value: ResourceStatus; label: string; hint: string }> = [
  { value: 'published', label: 'Published', hint: 'Live according to its visibility.' },
  { value: 'draft', label: 'Draft', hint: 'Only the owner and admins can see it.' },
  { value: 'archived', label: 'Archived', hint: 'Hidden from lists; links keep working for the owner and admins.' }
]

const statusHint = computed(() => statusOptions.find(o => o.value === model.value.status)?.hint ?? '')

function inputType(field: ResourceFieldDef): string {
  const kind = field.kind ?? field.type
  return kind === 'number' ? 'number' : kind === 'url' ? 'url' : 'text'
}
</script>

<template>
  <div class="details">
    <div class="field" :class="{ 'field--invalid': errorFor('title') }">
      <label for="d-title" class="field__label">Title <span class="field__req" aria-hidden="true">*</span></label>
      <input
        id="d-title"
        class="control"
        type="text"
        :value="model.title"
        :maxlength="TITLE_MAX_LENGTH"
        :placeholder="`e.g. ${examples.title}`"
        :disabled="disabled"
        required
        aria-required="true"
        :aria-invalid="errorFor('title') ? 'true' : undefined"
        :aria-describedby="errorFor('title') ? 'd-title-error' : undefined"
        @input="update('title', ($event.target as HTMLInputElement).value)"
        @blur="touch('title')"
      >
      <div class="field__foot">
        <p v-if="errorFor('title')" id="d-title-error" class="field__error">{{ errorFor('title') }}</p>
        <span class="field__count">{{ model.title.length }} / {{ TITLE_MAX_LENGTH }}</span>
      </div>
    </div>

    <div class="field" :class="{ 'field--invalid': errorFor('description') }">
      <label for="d-desc" class="field__label">Description</label>
      <textarea
        id="d-desc"
        class="control control--area"
        rows="4"
        :value="model.description"
        :maxlength="DESCRIPTION_MAX_LENGTH"
        :placeholder="`e.g. ${examples.description}`"
        :disabled="disabled"
        :aria-invalid="errorFor('description') ? 'true' : undefined"
        @input="update('description', ($event.target as HTMLTextAreaElement).value)"
        @blur="touch('description')"
      />
      <div class="field__foot">
        <p v-if="errorFor('description')" class="field__error">{{ errorFor('description') }}</p>
        <p v-else class="field__hint">Shown on the resource page and in search results.</p>
        <span class="field__count">{{ model.description.length }} / {{ DESCRIPTION_MAX_LENGTH }}</span>
      </div>
    </div>

    <fieldset class="field" :class="{ 'field--invalid': errorFor('visibility') }">
      <legend class="field__label">Who can see it <span class="field__req" aria-hidden="true">*</span></legend>
      <div class="options" role="radiogroup" aria-label="Visibility">
        <label v-for="v in visibilityOptions" :key="v.value" class="option" :class="{ 'option--active': model.visibility === v.value }">
          <input
            type="radio"
            name="d-visibility"
            class="visually-hidden"
            :value="v.value"
            :checked="model.visibility === v.value"
            :disabled="disabled"
            @change="update('visibility', v.value)"
          >
          <span class="option__label">{{ v.label }}</span>
          <span class="option__hint">{{ v.hint }}</span>
        </label>
      </div>
      <p v-if="errorFor('visibility')" class="field__error">{{ errorFor('visibility') }}</p>
    </fieldset>

    <fieldset class="field">
      <legend class="field__label">Status <span class="field__req" aria-hidden="true">*</span></legend>
      <div class="segmented" role="radiogroup" aria-label="Status">
        <label v-for="s in statusOptions" :key="s.value" class="segmented__item" :class="{ 'segmented__item--active': model.status === s.value }">
          <input
            type="radio"
            name="d-status"
            class="visually-hidden"
            :value="s.value"
            :checked="model.status === s.value"
            :disabled="disabled"
            @change="update('status', s.value)"
          >
          {{ s.label }}
        </label>
      </div>
      <p class="field__hint">{{ statusHint }}</p>
    </fieldset>

    <div class="field-row">
      <div class="field" :class="{ 'field--invalid': errorFor('license') }">
        <label for="d-license" class="field__label">License <span class="field__req" aria-hidden="true">*</span></label>
        <select
          id="d-license"
          class="control control--select"
          :value="model.license"
          :disabled="disabled"
          required
          @change="update('license', ($event.target as HTMLSelectElement).value); touch('license')"
        >
          <option v-for="l in RESOURCE_LICENSES" :key="l" :value="l">{{ l }}</option>
        </select>
        <p v-if="errorFor('license')" class="field__error">{{ errorFor('license') }}</p>
        <p v-else class="field__hint"><NuxtLink to="/legal/license" target="_blank" class="field__link">What the licenses allow</NuxtLink></p>
      </div>

      <div class="field" :class="{ 'field--invalid': errorFor('attribution') }">
        <label for="d-attr" class="field__label">
          Attribution
          <span v-if="attributionRequired" class="field__req" aria-hidden="true">*</span>
        </label>
        <input
          id="d-attr"
          class="control"
          type="text"
          :value="model.attribution"
          maxlength="1000"
          :placeholder="`e.g. ${examples.attribution}`"
          :disabled="disabled"
          :aria-required="attributionRequired ? 'true' : undefined"
          :aria-invalid="errorFor('attribution') ? 'true' : undefined"
          @input="update('attribution', ($event.target as HTMLInputElement).value)"
          @blur="touch('attribution')"
        >
        <p v-if="errorFor('attribution')" class="field__error">{{ errorFor('attribution') }}</p>
        <p v-else class="field__hint">{{ attributionRequired ? `${model.license} requires crediting the author.` : 'Credit shown on the resource page.' }}</p>
      </div>
    </div>

    <div class="field" :class="{ 'field--invalid': errorFor('tags') }">
      <label for="d-tags" class="field__label">Tags</label>
      <input
        id="d-tags"
        class="control"
        type="text"
        :value="model.tags"
        :placeholder="`e.g. ${examples.tags}`"
        :disabled="disabled"
        @input="update('tags', ($event.target as HTMLInputElement).value)"
        @blur="touch('tags')"
      >
      <ul v-if="tagList.length" class="tags" aria-label="Tags that will be saved">
        <li v-for="tag in tagList" :key="tag" class="tags__item">
          {{ tag }}
          <button v-if="!disabled" type="button" class="tags__remove" :aria-label="`Remove tag ${tag}`" @click="removeTag(tag)">×</button>
        </li>
      </ul>
      <p v-if="errorFor('tags')" class="field__error">{{ errorFor('tags') }}</p>
      <p v-else class="field__hint">Separate with commas. Up to 20, used for search.</p>
    </div>

    <fieldset v-if="def.fields.length" class="group">
      <legend class="group__title">{{ def.label }} details</legend>
      <div class="group__grid">
        <div
          v-for="field in def.fields"
          :key="field.key"
          class="field"
          :class="{ 'field--invalid': errorFor(`metadata.${field.key}`) }"
        >
          <label :for="`d-meta-${field.key}`" class="field__label">
            {{ field.label }}
            <span v-if="field.required" class="field__req" aria-hidden="true">*</span>
          </label>
          <select
            v-if="(field.kind ?? field.type) === 'select'"
            :id="`d-meta-${field.key}`"
            class="control control--select"
            :value="metaValue(field.key)"
            :disabled="disabled"
            :aria-required="field.required ? 'true' : undefined"
            :aria-invalid="errorFor(`metadata.${field.key}`) ? 'true' : undefined"
            @change="updateMeta(field.key, ($event.target as HTMLSelectElement).value); touch(`metadata.${field.key}`)"
          >
            <option value="">{{ field.required ? 'Choose…' : 'Not specified' }}</option>
            <option v-for="o in field.options" :key="o.value" :value="o.value">{{ o.label }}</option>
          </select>
          <input
            v-else
            :id="`d-meta-${field.key}`"
            class="control"
            :type="inputType(field)"
            :inputmode="inputType(field) === 'number' ? 'decimal' : undefined"
            :min="field.min"
            :max="field.max"
            :maxlength="field.maxLength"
            :value="metaValue(field.key)"
            :placeholder="field.placeholder ? `e.g. ${field.placeholder}` : undefined"
            :disabled="disabled"
            :aria-required="field.required ? 'true' : undefined"
            :aria-invalid="errorFor(`metadata.${field.key}`) ? 'true' : undefined"
            @input="updateMeta(field.key, ($event.target as HTMLInputElement).value)"
            @blur="touch(`metadata.${field.key}`)"
          >
          <p v-if="errorFor(`metadata.${field.key}`)" class="field__error">{{ errorFor(`metadata.${field.key}`) }}</p>
          <p v-else-if="field.hint" class="field__hint">{{ field.hint }}</p>
        </div>
      </div>
    </fieldset>

    <p class="legend"><span class="field__req" aria-hidden="true">*</span> Required</p>
  </div>
</template>

<style lang="scss" scoped>
.details {
  display: flex;
  flex-direction: column;
  gap: 1.5rem;
}

fieldset {
  min-width: 0;
  border: 0;
}

.field {
  display: flex;
  flex-direction: column;
  gap: 0.45rem;
  min-width: 0;

  &__label {
    font-size: 0.74rem;
    font-weight: 500;
    color: var(--fg);
  }

  &__req { color: var(--fg-muted); }

  &__foot {
    display: flex;
    justify-content: space-between;
    gap: 1rem;
  }

  &__hint,
  &__error,
  &__count {
    font-size: 0.68rem;
    line-height: 1.6;
  }

  &__hint { color: var(--fg-dim); }
  &__error { color: var(--danger); }

  &__count {
    margin-left: auto;
    font-family: var(--font-mono);
    color: var(--fg-dim);
  }

  &__link {
    color: var(--fg-muted);
    text-decoration: underline;
    text-underline-offset: 2px;
  }
}

.field-row {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 1.25rem;

  @media (max-width: 640px) { grid-template-columns: 1fr; }
}

.control {
  width: 100%;
  padding: 0.75rem 0.9rem;
  font-size: 0.8rem;
  color: var(--fg);
  background: var(--surface);
  border: 1px solid var(--line-strong);
  border-radius: var(--radius);
  transition: border-color 0.15s var(--ease);

  &::placeholder { color: rgba(245, 245, 246, 0.28); }
  &:hover:not(:disabled) { border-color: rgba(245, 245, 246, 0.3); }

  &:focus {
    outline: none;
    border-color: var(--fg);
  }

  &:disabled { opacity: 0.6; }

  &--area {
    min-height: 6rem;
    line-height: 1.7;
    resize: vertical;
  }

  &--select {
    appearance: none;
    padding-right: 2.25rem;
    background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 24 24' fill='none' stroke='%23f5f5f6' stroke-width='2'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E");
    background-repeat: no-repeat;
    background-position: right 0.9rem center;
  }

  .field--invalid & { border-color: rgba(248, 113, 113, 0.6); }
}

.options {
  display: grid;
  gap: 0.5rem;
}

.option {
  display: flex;
  flex-direction: column;
  gap: 0.2rem;
  padding: 0.85rem 1rem;
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: var(--radius);
  cursor: pointer;
  transition: border-color 0.15s var(--ease);

  &:hover { border-color: var(--line-strong); }
  &:has(input:focus-visible) { outline: 2px solid var(--fg); outline-offset: 2px; }

  &--active {
    border-color: var(--fg);
    background: var(--surface-2);
  }

  &__label { font-size: 0.8rem; font-weight: 500; }
  &__hint { font-size: 0.7rem; line-height: 1.6; color: var(--fg-muted); }
}

.segmented {
  display: inline-flex;
  align-self: flex-start;
  padding: 0.25rem;
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: 999px;

  &__item {
    padding: 0.5rem 1rem;
    font-size: 0.72rem;
    color: var(--fg-muted);
    border-radius: 999px;
    cursor: pointer;
    transition: background-color 0.15s, color 0.15s;

    &:hover { color: var(--fg); }
    &:has(input:focus-visible) { outline: 2px solid var(--fg); outline-offset: 1px; }

    &--active {
      color: var(--bg);
      background: var(--fg);

      &:hover { color: var(--bg); }
    }
  }
}

.tags {
  display: flex;
  flex-wrap: wrap;
  gap: 0.35rem;
  list-style: none;

  &__item {
    display: inline-flex;
    align-items: center;
    gap: 0.35rem;
    padding: 0.25rem 0.4rem 0.25rem 0.7rem;
    font-size: 0.68rem;
    border: 1px solid var(--line-strong);
    border-radius: 999px;
  }

  &__remove {
    display: grid;
    place-items: center;
    width: 1.1rem;
    height: 1.1rem;
    padding: 0;
    font-size: 0.8rem;
    line-height: 1;
    color: var(--fg-muted);
    background: none;
    border: 0;
    border-radius: 50%;
    cursor: pointer;

    &:hover { color: var(--fg); background: var(--bg-hover); }
  }
}

.group {
  padding-top: 1.5rem;
  border-top: 1px solid var(--line);

  &__title {
    margin-bottom: 1rem;
    font-size: 0.95rem;
    font-weight: 700;
    letter-spacing: -0.02em;
  }

  &__grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 1.25rem;

    @media (max-width: 640px) { grid-template-columns: 1fr; }
  }
}

.legend {
  font-size: 0.66rem;
  color: var(--fg-dim);
}
</style>
