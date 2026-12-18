<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import { withBase } from 'vitepress'
import catalog from '../../../../mods/pla7/catalog.json'

const categories = [
  { id: 'all', label: '全部' },
  { id: 'yue-qingshu', label: '月清疏' },
  { id: 'academy', label: '刀战学院' },
  { id: 'weapon', label: '武器' }
]
const counts = Object.fromEntries(
  categories.map(({ id }) => [
    id,
    id === 'all' ? catalog.length : catalog.filter((item) => item.category === id).length
  ])
)
const filter = ref('all')
const items = computed(() =>
  catalog.filter((item) => filter.value === 'all' || item.category === filter.value)
)
const current = ref<(typeof catalog)[number]>()
const dialog = ref<HTMLDialogElement>()
const imageFailed = ref(false)
let trigger: HTMLElement | null = null
const categoryLabel = (id: string) => categories.find((category) => category.id === id)?.label
const imageUrl = (kind: 'covers' | 'previews', id: string) =>
  withBase('/mods/pla7/' + kind + '/' + id + '.webp')

async function preview(item: (typeof catalog)[number], event: MouseEvent) {
  trigger = event.currentTarget as HTMLElement
  imageFailed.value = false
  current.value = item
  await nextTick()
  dialog.value?.showModal()
}

function restoreFocus() {
  current.value = undefined
  trigger?.focus()
  trigger = null
}
</script>

<template>
  <main class="mod-gallery">
    <div class="gallery-inner">
      <a class="back" :href="withBase('/guide/about#tools')">← 返回关于</a>
      <h1>仙剑七 MOD 图鉴</h1>
      <h2 class="hud-heading"><i />分类<span />CATEGORY</h2>
      <div class="filters" role="group" aria-label="MOD 分类">
        <button
          v-for="category in categories"
          :key="category.id"
          type="button"
          :aria-pressed="filter === category.id"
          @click="filter = category.id"
        >
          {{ category.label }} <small>{{ counts[category.id] }}</small>
        </button>
      </div>
      <ul class="mod-grid">
        <li v-for="(item, index) in items" :key="item.id">
          <button class="mod-card" type="button" @click="preview(item, $event)">
            <img
              :src="imageUrl('covers', item.id)"
              :loading="index < 3 ? 'eager' : 'lazy'"
              alt=""
              decoding="async"
            />
            <span class="caption">
              <strong>{{ item.title }}</strong>
              <span>{{ categoryLabel(item.category) }}</span>
            </span>
          </button>
        </li>
      </ul>
    </div>

    <dialog
      ref="dialog"
      class="mod-dialog"
      aria-labelledby="pla7-preview-title"
      @close="restoreFocus"
      @click.self="dialog?.close()"
    >
      <div v-if="current" class="preview">
        <div class="preview-image">
          <p v-if="imageFailed" role="status">大图加载失败</p>
          <img
            v-else
            :src="imageUrl('previews', current.id)"
            :alt="current.title"
            @error="imageFailed = true"
          />
        </div>
        <div class="preview-info">
          <button type="button" autofocus @click="dialog?.close()">
            关闭 <span aria-hidden="true">×</span>
          </button>
          <p class="hud-heading"><i />预览<span />PREVIEW</p>
          <h2 id="pla7-preview-title">{{ current.title }}</h2>
          <p>{{ categoryLabel(current.category) }}</p>
        </div>
      </div>
    </dialog>
  </main>
</template>

<style scoped>
.mod-gallery {
  --gold: #c9ac67;
  --gold-bright: #e6cf95;
  --gold-dim: rgba(201, 172, 103, 0.3);
  --cream: #fafae9;
  --bg-0: #14161a;
  --bg-1: #1b1e23;
  --hair: rgba(201, 172, 103, 0.2);
  --latin: Bahnschrift, 'DIN Alternate', 'Segoe UI', sans-serif;
  min-height: calc(100vh - var(--vp-nav-height));
  color: var(--cream);
  border-top: 1px solid var(--gold);
  background:
    repeating-linear-gradient(115deg, #ffffff05 0 1px, transparent 1px 5px),
    radial-gradient(ellipse at top right, #c9ac671b, transparent 52%),
    linear-gradient(168deg, var(--bg-1), var(--bg-0) 55%);
}
.mod-gallery:has(dialog[open]) {
  overscroll-behavior: contain;
}
:global(html:has(.mod-dialog[open])) {
  overflow: hidden;
}
.gallery-inner {
  max-width: 1136px;
  margin: auto;
  padding: 40px clamp(18px, 5vw, 64px) 72px;
}
.back {
  color: var(--gold-bright);
  font-size: 14px;
}
h1 {
  margin: 20px 0 30px;
  font-size: clamp(28px, 4.5vw, 48px);
  font-weight: 700;
  line-height: 1.15;
}
.hud-heading {
  display: flex;
  align-items: center;
  gap: 10px;
  font: 600 13px/1.4 var(--latin);
  letter-spacing: 2px;
  color: var(--gold-bright);
}
.hud-heading i {
  width: 6px;
  height: 6px;
  background: var(--gold);
  transform: rotate(45deg);
}
.hud-heading span {
  flex: 1;
  height: 1px;
  background: linear-gradient(90deg, var(--gold-dim), transparent);
}
.filters {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin: 14px 0 22px;
}
.filters button,
.preview-info button {
  border: 1px solid var(--hair);
  padding: 8px 14px;
  color: var(--cream);
}
.filters button[aria-pressed='true'] {
  border-color: var(--gold);
  color: var(--gold-bright);
  background: #c9ac6718;
}
.filters small {
  font-family: var(--latin);
  margin-left: 4px;
}
.mod-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 20px;
  list-style: none;
  margin: 0;
  padding: 0;
}
.mod-card {
  position: relative;
  display: block;
  width: 100%;
  height: 100%;
  text-align: left;
  border: 1px solid var(--hair);
  background: #ffffff09;
  transition: border-color 0.18s;
}
.mod-card::before,
.mod-card::after {
  content: '';
  position: absolute;
  z-index: 1;
  width: 10px;
  height: 10px;
  border: 0 solid var(--gold);
  pointer-events: none;
}
.mod-card::before {
  top: -1px;
  left: -1px;
  border-width: 1.5px 0 0 1.5px;
}
.mod-card::after {
  bottom: -1px;
  right: -1px;
  border-width: 0 1.5px 1.5px 0;
}
.mod-card:hover,
.preview-info button:hover {
  border-color: var(--gold);
}
.mod-gallery :focus-visible {
  outline: 2px solid var(--gold-bright);
  outline-offset: 4px;
}
.mod-card img {
  display: block;
  width: 100%;
  aspect-ratio: 4 / 5;
  object-fit: contain;
  background: var(--bg-0);
}
.caption {
  display: grid;
  align-content: start;
  gap: 4px;
  padding: 12px 14px;
}
.caption strong {
  font-weight: 600;
}
.caption > span,
.preview-info > p:last-child {
  font-size: 13px;
  color: var(--gold-bright);
}
.mod-dialog {
  position: fixed;
  inset: 0;
  margin: auto;
  width: min(920px, calc(100% - 32px));
  max-height: 90dvh;
  overflow: auto;
  padding: 0;
  color: inherit;
  background: var(--bg-1);
  border: 1px solid var(--gold);
}
.mod-dialog::backdrop {
  background: #000c;
}
.preview {
  display: grid;
  grid-template-columns: minmax(0, 2.4fr) minmax(200px, 1fr);
}
.preview-image {
  display: grid;
  place-items: center;
  min-height: 160px;
  background: var(--bg-0);
}
.preview-image img {
  display: block;
  max-height: 84dvh;
  width: 100%;
  object-fit: contain;
}
.preview-info {
  display: grid;
  align-content: start;
  gap: 14px;
  padding: 18px;
}
.preview-info button {
  justify-self: end;
}
.preview-info h2 {
  font-size: 22px;
  font-weight: 650;
}
@media (max-width: 880px) {
  .mod-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
@media (max-width: 540px) {
  .mod-grid,
  .preview {
    grid-template-columns: minmax(0, 1fr);
  }
  .preview-info {
    order: -1;
  }
  .preview-image img {
    max-height: 62dvh;
  }
}
@media (prefers-reduced-motion: reduce) {
  .mod-card {
    transition: none;
  }
}
</style>
