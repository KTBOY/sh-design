<script setup lang="ts">
import {
  computed,
  nextTick,
  onActivated,
  onBeforeUnmount,
  onDeactivated,
  onMounted,
  ref,
  shallowRef,
  watch
} from 'vue'
import { lazyImageProps, lazyImageEmits, LAZY_IMAGE_DEFAULT_ERROR_TEXT } from './lazy-image'
import type { LazyImageStatus } from './lazy-image'
import { imageErrorDataUrl } from '../../../assets/image-error'
import { eyeIconDataUrl } from '../../../assets/eye-icon'
import { observeIntersection } from '../../../utils/intersection'
import ImageViewer from './image-viewer.vue'

defineOptions({ name: 'ShLazyImage' })

const props = defineProps(lazyImageProps)
const emit = defineEmits(lazyImageEmits)

const root = ref<HTMLElement | null>(null)
const status = ref<LazyImageStatus>(props.lazy === 'observer' ? 'idle' : 'loading')

interface ImageSource {
  id: number
  url: string
  isObject: boolean
}

const displayed = shallowRef<ImageSource>()
const pending = shallowRef<ImageSource>()
const images = computed(() => [displayed.value, pending.value].filter((source) => !!source))
let imageId = 0
let generation = 0
let requesting = false
let started = false
let active = true
let nearViewport = true
let notifying = false
let pollTimer: ReturnType<typeof setInterval> | undefined
let stopObserving: (() => void) | undefined

const errorImage = computed(() => props.errorSrc || imageErrorDataUrl)
const nativeLoading = computed<'lazy' | 'eager'>(() => (props.lazy === true ? 'lazy' : 'eager'))

// `error-text` accepts `false` / `null` / `''` to omit the text node entirely
// (fallback image only); `true` falls back to the default text.
const normalizedErrorText = computed(() => {
  const t = props.errorText
  if (typeof t === 'string') return t
  return t === true ? LAZY_IMAGE_DEFAULT_ERROR_TEXT : ''
})

// Preview: an explicit list enables navigation; otherwise preview the loaded image.
const previewList = computed(() => {
  if (props.previewSrcList.length) return props.previewSrcList
  return displayed.value ? [displayed.value.url] : []
})
const previewable = computed(() => props.preview && previewList.value.length > 0)
const showPreviewMask = computed(() => previewable.value && status.value === 'loaded')
const viewerOpen = ref(false)

function openPreview() {
  if (!showPreviewMask.value) return
  viewerOpen.value = true
}

function onViewerSwitch(payload: { index: number; url: string }) {
  emit('switch', payload)
}

function onViewerClose(payload: { index: number; url: string }) {
  viewerOpen.value = false
  emit('close', payload)
}

function toSize(v: string | number): string | undefined {
  if (v === '' || v === undefined || v === null) return undefined
  return typeof v === 'number' ? `${v}px` : v
}

const wrapperStyle = computed(() => ({
  width: toSize(props.width),
  height: toSize(props.height),
  borderRadius: typeof props.radius === 'number' ? `${props.radius}px` : props.radius
}))

function clearImage(target: typeof pending) {
  if (target.value?.isObject) URL.revokeObjectURL(target.value.url)
  target.value = undefined
}

function prepareImage() {
  clearImage(pending)
  if (!props.keepPreviousOnReload) clearImage(displayed)
  status.value = displayed.value ? 'loaded' : 'loading'
}

function setPending(url: string, isObject = false) {
  if (url) pending.value = { id: ++imageId, url, isObject }
}

// A parent state update from these events can recreate an inline loader in the
// same Vue flush. Later polls still read the newest callback from props.
function notifyImage(notify: () => void) {
  notifying = true
  notify()
  // Also cover handlers that await nextTick before updating the parent.
  nextTick(() => {
    nextTick(() => {
      notifying = false
    })
  })
}

function failImage(error?: Error) {
  clearImage(pending)
  status.value = displayed.value ? 'loaded' : 'error'
  notifyImage(() => emit('error', error ? { error } : {}))
}

async function runLoader() {
  const loader = props.loader
  if (!loader || requesting || pending.value) return
  const requestGeneration = generation
  requesting = true
  prepareImage()
  try {
    const result = await loader()
    if (requestGeneration !== generation) return
    if (typeof result === 'string') setPending(result)
    else setPending(URL.createObjectURL(result), true)
  } catch (e) {
    if (requestGeneration === generation) failImage(e instanceof Error ? e : new Error(String(e)))
  } finally {
    if (requestGeneration === generation) requesting = false
  }
}

function syncPolling() {
  clearInterval(pollTimer)
  pollTimer = undefined
  if (active && nearViewport && started && props.loader && props.pollInterval > 0) {
    pollTimer = setInterval(runLoader, props.pollInterval)
  }
}

function replaceSource() {
  generation++
  requesting = false
  clearImage(pending)
  if (props.loader) void runLoader()
  else {
    prepareImage()
    setPending(props.src)
  }
}

function start() {
  if (started) return
  started = true
  replaceSource()
  syncPolling()
}

function onImgLoad(source: ImageSource) {
  if (pending.value !== source) return
  clearImage(displayed)
  displayed.value = source
  pending.value = undefined
  status.value = 'loaded'
  notifyImage(() => emit('load', { url: source.url }))
}

function onImgError(source: ImageSource) {
  if (pending.value === source) failImage()
}

function syncVisibility() {
  stopObserving?.()
  stopObserving = undefined
  nearViewport = true
  const polling = !!props.loader && props.pollInterval > 0
  if (props.lazy === 'observer' && root.value && (!started || polling)) {
    stopObserving = observeIntersection(
      root.value,
      (entries) => {
        nearViewport = entries[entries.length - 1].isIntersecting
        if (nearViewport && !polling) {
          stopObserving?.()
          stopObserving = undefined
        }
        if (!started && nearViewport) start()
        else syncPolling()
      },
      { rootMargin: props.rootMargin, threshold: 0.01 }
    )
    nearViewport = !stopObserving
  }
  if (!started && nearViewport) start()
  else syncPolling()
}

onMounted(syncVisibility)
onDeactivated(() => {
  active = false
  // Teleported content lives outside the cached subtree.
  viewerOpen.value = false
  stopObserving?.()
  stopObserving = undefined
  syncPolling()
})
onActivated(() => {
  if (active) return
  active = true
  syncVisibility()
})

onBeforeUnmount(() => {
  generation++
  started = false
  syncPolling()
  stopObserving?.()
  stopObserving = undefined
  clearImage(pending)
  clearImage(displayed)
})

watch(
  [() => props.loader, () => props.src, () => props.pollInterval],
  ([loader, src, interval], [previousLoader, previousSrc, previousInterval]) => {
    const modeChanged = !!loader !== !!previousLoader
    if (!started) {
      if (active && (modeChanged || interval !== previousInterval)) syncVisibility()
      return
    }
    const loaderChanged = !!loader && loader !== previousLoader && !notifying
    if (modeChanged || loaderChanged || (!loader && src !== previousSrc)) replaceSource()
    if (active && (modeChanged || interval !== previousInterval)) syncVisibility()
  }
)
</script>

<template>
  <div ref="root" class="sh-lazy-image" :class="`is-${status}`" :style="wrapperStyle">
    <!-- Loading placeholder: custom slot > placeholder image > skeleton -->
    <div v-if="status === 'idle' || status === 'loading'" class="sh-lazy-image__placeholder">
      <slot name="placeholder">
        <img
          v-if="placeholderSrc"
          class="sh-lazy-image__placeholder-img"
          :src="placeholderSrc"
          alt=""
          draggable="false"
        />
        <div v-else-if="skeleton" class="sh-lazy-image__skeleton" />
      </slot>
    </div>

    <!-- Error fallback: image + text, fully overridable via the `error` slot -->
    <div v-if="status === 'error'" class="sh-lazy-image__error">
      <slot name="error" :src="errorImage" :text="normalizedErrorText">
        <img
          v-if="showErrorImage"
          class="sh-lazy-image__error-img"
          :src="errorImage"
          :alt="normalizedErrorText"
          draggable="false"
        />
        <span v-if="normalizedErrorText" class="sh-lazy-image__error-text">{{
          normalizedErrorText
        }}</span>
      </slot>
    </div>

    <!-- Keep the loaded node until its replacement has loaded successfully. -->
    <img
      v-for="image in images"
      :key="image.id"
      class="sh-lazy-image__inner"
      :class="{ 'is-pending': image === pending }"
      :aria-hidden="image === pending ? true : undefined"
      :src="image.url"
      :alt="alt"
      :style="{ objectFit: fit }"
      :loading="nativeLoading"
      decoding="async"
      draggable="false"
      @load="onImgLoad(image)"
      @error="onImgError(image)"
    />

    <!-- Overlay content (e.g. captions, badges) -->
    <slot />

    <!-- Preview hover mask: eye icon + text, opens the fullscreen viewer -->
    <div v-if="showPreviewMask" class="sh-lazy-image__preview-mask" @click="openPreview">
      <slot name="preview-mask">
        <img class="sh-lazy-image__preview-eye" :src="eyeIconDataUrl" alt="" draggable="false" />
        <span class="sh-lazy-image__preview-text">预览</span>
      </slot>
    </div>

    <!-- Fullscreen preview viewer (teleported to body by itself) -->
    <ImageViewer
      v-if="viewerOpen"
      :url-list="previewList"
      :initial-index="previewInitialIndex"
      :zoom-rate="previewZoomRate"
      :min-scale="previewMinScale"
      :max-scale="previewMaxScale"
      :close-on-press-escape="previewCloseOnPressEscape"
      :hide-on-click-modal="previewHideOnClickModal"
      :alt="alt"
      @switch="onViewerSwitch"
      @close="onViewerClose"
    />
  </div>
</template>

<style scoped>
.sh-lazy-image {
  position: relative;
  display: block;
  width: 100%;
  height: 100%;
  overflow: hidden;
  background-color: var(--sh-color-bg-hover);
}

.sh-lazy-image__inner {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  opacity: 0;
  transition: opacity 0.35s ease;
}

.sh-lazy-image__inner:not(.is-pending) {
  opacity: 1;
}

.sh-lazy-image__placeholder {
  position: absolute;
  inset: 0;
}

.sh-lazy-image__placeholder-img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.sh-lazy-image__skeleton {
  width: 100%;
  height: 100%;
  background: linear-gradient(90deg, #f2f3f5 25%, #e6e8eb 37%, #f2f3f5 63%);
  background-size: 400% 100%;
  animation: sh-lazy-image-shimmer 1.4s ease infinite;
}

.sh-lazy-image__error {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
  align-items: center;
  justify-content: center;
  padding: 12px;
  background-color: var(--sh-color-bg-hover);
}

.sh-lazy-image__error-img {
  max-width: 60%;
  max-height: 60%;
  object-fit: contain;
}

.sh-lazy-image__error-text {
  font-size: var(--sh-font-size-sm);
  color: var(--sh-color-text-secondary);
}

.sh-lazy-image__preview-mask {
  position: absolute;
  inset: 0;
  z-index: 1;
  display: flex;
  flex-direction: column;
  gap: 6px;
  align-items: center;
  justify-content: center;
  background-color: rgba(0, 0, 0, 0.5);
  color: #fff;
  font-size: var(--sh-font-size-sm);
  cursor: zoom-in;
  opacity: 0;
  transition: opacity 0.25s ease;
}

.sh-lazy-image:hover .sh-lazy-image__preview-mask {
  opacity: 1;
}

.sh-lazy-image__preview-eye {
  width: 20px;
  height: 20px;
}

.sh-lazy-image__preview-text {
  line-height: 1;
}

@media (prefers-reduced-motion: reduce) {
  .sh-lazy-image__preview-mask {
    transition: none;
  }
}

@keyframes sh-lazy-image-shimmer {
  0% {
    background-position: 100% 50%;
  }
  100% {
    background-position: 0 50%;
  }
}
</style>
