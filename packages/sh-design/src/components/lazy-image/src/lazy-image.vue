<script setup lang="ts">
import { computed, getCurrentInstance, onDeactivated, ref, shallowRef } from 'vue'
import { lazyImageProps, lazyImageEmits } from './lazy-image'
import { useImageSource } from './useImageSource'
import { useShConfig } from '../../../config'
import { imageErrorDataUrl } from '../../../assets/image-error'
import { eyeIconDataUrl } from '../../../assets/eye-icon'
import ImageViewer from './image-viewer.vue'

defineOptions({ name: 'ShLazyImage' })

const props = defineProps(lazyImageProps)
const emit = defineEmits(lazyImageEmits)
const { messages } = useShConfig()
const instance = getCurrentInstance()

const root = ref<HTMLElement | null>(null)
const imageNodes = shallowRef<HTMLImageElement[]>([])
const { status, displayed, pending, images, onImgLoad, onImgError } = useImageSource(
  props,
  emit,
  root,
  imageNodes
)

const errorImage = computed(() => props.errorSrc || imageErrorDataUrl)
const nativeLoading = computed<'lazy' | 'eager'>(() => (props.lazy === true ? 'lazy' : 'eager'))

// Read the raw binding on each render. Adding or removing an explicit string
// equal to the legacy prop default does not change the resolved prop value.
function normalizedErrorText() {
  const text = props.errorText
  const raw = instance?.vnode.props
  if (text === true || (raw?.errorText === undefined && raw?.['error-text'] === undefined)) {
    return messages.value.imageError
  }
  return typeof text === 'string' ? text : ''
}

// Preview: an explicit list enables navigation; otherwise preview the loaded image.
const previewList = computed(() => {
  if (props.previewSrcList.length) return props.previewSrcList
  return displayed.value ? [displayed.value.url] : []
})
const previewable = computed(() => props.preview && previewList.value.length > 0)
const showPreviewMask = computed(() => previewable.value && status.value === 'loaded')
const viewerOpen = ref(false)

onDeactivated(() => {
  // Teleported content lives outside the cached subtree.
  viewerOpen.value = false
})

function openPreview(event: Event) {
  if (!showPreviewMask.value || viewerOpen.value) return
  // Touch browsers do not always focus a tapped role="button". Give the
  // viewer a stable return target regardless of how the preview was opened.
  const trigger = event.currentTarget as HTMLElement
  if (!trigger.contains(trigger.ownerDocument.activeElement)) trigger.focus({ preventScroll: true })
  viewerOpen.value = true
}

function onPreviewKeydown(event: KeyboardEvent) {
  if (event.isComposing || event.defaultPrevented) return
  if (event.key !== 'Enter' && event.key !== ' ' && event.key !== 'Spacebar') return
  event.preventDefault()
  event.stopPropagation()
  if (!event.repeat) openPreview(event)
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
      <slot name="error" :src="errorImage" :text="normalizedErrorText()">
        <img
          v-if="showErrorImage"
          class="sh-lazy-image__error-img"
          :src="errorImage"
          :alt="normalizedErrorText()"
          draggable="false"
        />
        <span v-if="normalizedErrorText()" class="sh-lazy-image__error-text">{{
          normalizedErrorText()
        }}</span>
      </slot>
    </div>

    <!-- Keep the loaded node until its replacement has loaded successfully. -->
    <img
      v-for="image in images"
      :key="image.id"
      ref="imageNodes"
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
    <div
      v-if="showPreviewMask"
      class="sh-lazy-image__preview-mask"
      role="button"
      tabindex="0"
      aria-haspopup="dialog"
      :aria-label="alt ? `${messages.preview} ${alt}` : messages.preview"
      @click="openPreview"
      @keydown.self="onPreviewKeydown"
    >
      <slot name="preview-mask">
        <img class="sh-lazy-image__preview-eye" :src="eyeIconDataUrl" alt="" draggable="false" />
        <span class="sh-lazy-image__preview-text">{{ messages.preview }}</span>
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
  background: linear-gradient(
    90deg,
    var(--sh-skeleton-bg, #f2f3f5) 25%,
    var(--sh-skeleton-highlight, #e6e8eb) 37%,
    var(--sh-skeleton-bg, #f2f3f5) 63%
  );
  background-size: 400% 100%;
  animation: sh-lazy-image-shimmer var(--sh-skeleton-duration, 1.4s) ease infinite;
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
  background-color: var(--sh-lazy-image-preview-mask, var(--sh-image-viewer-mask, rgba(0, 0, 0, 0.5)));
  color: var(--sh-lazy-image-preview-color, var(--sh-image-viewer-color, #fff));
  font-size: var(--sh-font-size-sm);
  cursor: zoom-in;
  opacity: 0;
  transition: opacity 0.25s ease;
}

.sh-lazy-image:hover .sh-lazy-image__preview-mask {
  opacity: 1;
}

.sh-lazy-image__preview-mask:focus-visible {
  opacity: 1;
  outline: 2px solid currentColor;
  outline-offset: -4px;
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
