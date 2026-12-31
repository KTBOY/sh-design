<script setup lang="ts">
import { computed, onActivated, onDeactivated, onMounted, ref } from 'vue'
import PreviewDialog from '../../lazy-image/src/image-viewer.vue'
import { imageViewerProps, type ImageViewerPayload } from './image-viewer'

defineOptions({ name: 'ShImageViewer', inheritAttrs: false })

const props = defineProps(imageViewerProps)
const emit = defineEmits({
  'update:modelValue': (_value: boolean) => true,
  switch: (_payload: ImageViewerPayload) => true,
  close: (_payload: ImageViewerPayload) => true
})

// Initial render and SSR both produce an empty placeholder. A cached page
// must unmount its teleported dialog so it cannot retain focus or scroll lock.
const active = ref(false)
const open = computed(() => active.value && props.modelValue && !!props.urlList?.length)
const session = ref(0)

function activate() {
  active.value = true
}

onMounted(activate)
onActivated(activate)
onDeactivated(() => {
  active.value = false
})

function onClose(payload: ImageViewerPayload) {
  if (!open.value) return
  emit('update:modelValue', false)
  emit('close', payload)
  // If the parent keeps modelValue true, replace the faded-out dialog.
  // In the usual v-model case Vue removes the old one in the same update.
  session.value++
}
</script>

<template>
  <PreviewDialog
    v-if="open"
    :key="session"
    :url-list="urlList"
    :initial-index="initialIndex"
    :zoom-rate="zoomRate"
    :min-scale="minScale"
    :max-scale="maxScale"
    :close-on-press-escape="closeOnPressEscape"
    :hide-on-click-modal="hideOnClickModal"
    :alt="alt"
    @switch="emit('switch', $event)"
    @close="onClose"
  />
</template>
