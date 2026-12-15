<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { observeIntersection } from '../../../utils/intersection'
import { seamlessScrollProps, seamlessScrollEmits } from './seamless-scroll'

defineOptions({ name: 'ShSeamlessScroll' })

const props = defineProps(seamlessScrollProps)
const emit = defineEmits(seamlessScrollEmits)

const root = ref<HTMLElement | null>(null)
const track = ref<HTMLElement | null>(null)
const content = ref<HTMLElement | null>(null)

// Extra slot copies needed to cover the viewport seamlessly (0 = no scroll).
const copies = ref(1)

const horizontal = computed(() => props.direction === 'left' || props.direction === 'right')

// ---- Animation state. Deliberately NON-reactive: the rAF loop writes the
// transform straight to the DOM node, so Vue never re-renders per frame.
// This is the core perf difference vs. binding `:style` to a reactive ref. ----
let raf: number | undefined
let lastTs: number | undefined
let progress = 0 // scrolled distance within [0, contentSize)
let contentSize = 0 // size of one content copy along the scroll axis
let canScroll = false
let mounted = false
let hovered = false
let inView = true
let waiting = false // paused between steps (singleStep mode)
let started = false // `delay` elapsed
let loops = 0
let waitTimer: ReturnType<typeof setTimeout> | undefined
let delayTimer: ReturnType<typeof setTimeout> | undefined
let ro: ResizeObserver | null = null
let stopObserving: (() => void) | undefined

// Write the current progress to the DOM (GPU-composited transform).
function apply() {
  if (!track.value) return
  // up/left roll forward (0 → -size); down/right roll backward (-size → 0).
  const forward = props.direction === 'up' || props.direction === 'left'
  const t = forward ? -progress : progress - contentSize
  track.value.style.transform = horizontal.value
    ? `translate3d(${t}px, 0, 0)`
    : `translate3d(0, ${t}px, 0)`
}

function shouldRun() {
  return (
    mounted &&
    started &&
    canScroll &&
    inView &&
    props.active &&
    !waiting &&
    props.speed > 0 &&
    !(props.hoverPause && hovered)
  )
}

function schedule() {
  if (raf !== undefined || !shouldRun()) return
  const frame = requestAnimationFrame((time) => {
    if (raf !== frame) return
    raf = undefined
    tick(time)
  })
  raf = frame
}

function stop() {
  if (raf !== undefined) cancelAnimationFrame(raf)
  raf = undefined
  lastTs = undefined
}

function syncFrame() {
  if (shouldRun()) schedule()
  else stop()
}

function clearWait() {
  clearTimeout(waitTimer)
  waitTimer = undefined
  waiting = false
}

function advance(delta: number) {
  progress += delta
  if (progress >= contentSize) {
    progress -= contentSize
    loops += 1
    emit('loop', loops)
  }
  apply()
}

function tick(ts: number) {
  if (!shouldRun()) {
    stop()
    return
  }
  if (lastTs === undefined) {
    // First frame after (re)start: only take the timestamp, no jump.
    lastTs = ts
    schedule()
    return
  }
  // Time-based speed (px/s); clamp dt so background-tab gaps don't jump.
  const dt = Math.min((ts - lastTs) / 1000, 0.1)
  lastTs = ts
  let delta = props.speed * dt

  // Step mode: land exactly on the next stop line, then wait.
  if (props.singleStep > 0) {
    const stepEnd = (Math.floor(progress / props.singleStep) + 1) * props.singleStep
    if (progress + delta >= stepEnd) {
      delta = stepEnd - progress
      advance(delta)
      if (!mounted) return
      waiting = true
      lastTs = undefined
      waitTimer = setTimeout(() => {
        clearWait()
        schedule()
      }, props.singleWait)
      return
    }
  }
  advance(delta)
  schedule()
}

// Measure sizes; decide whether scrolling is needed and how many copies.
function measure() {
  if (!mounted || !root.value || !content.value) return
  const viewportSize = horizontal.value ? root.value.clientWidth : root.value.clientHeight
  contentSize = horizontal.value ? content.value.offsetWidth : content.value.offsetHeight
  canScroll = contentSize > 0 && (props.force || contentSize > viewportSize)
  if (canScroll) {
    copies.value = Math.max(1, Math.ceil(viewportSize / contentSize))
    progress = progress % contentSize
    apply()
    schedule()
  } else {
    copies.value = 0
    stop()
    clearWait()
    progress = 0
    if (track.value) track.value.style.transform = ''
  }
}

function onEnter() {
  hovered = true
  if (props.hoverPause) stop()
}

function onLeave() {
  hovered = false
  schedule()
}

// Manual wheel scrolling while hovered: adjusts `progress` directly and wraps
// through the seamless loop. Registered with { passive: false } so we can
// prevent the page from scrolling while the pointer is over the marquee.
function onWheelEvt(e: WheelEvent) {
  if (!props.wheel || !hovered || !canScroll) return
  e.preventDefault()
  // Wheel-down always moves content up/left (matches normal scroll intuition).
  const forward = props.direction === 'up' || props.direction === 'left'
  progress += forward ? e.deltaY : -e.deltaY
  progress = ((progress % contentSize) + contentSize) % contentSize
  apply()
}

function syncWheel(enabled: boolean) {
  if (enabled) root.value?.addEventListener('wheel', onWheelEvt, { passive: false })
  else root.value?.removeEventListener('wheel', onWheelEvt)
}

onMounted(() => {
  mounted = true
  started = props.delay <= 0
  measure()
  if (props.wheel) syncWheel(true)

  // Re-measure on container/content size changes (data updates included).
  if (typeof ResizeObserver !== 'undefined') {
    ro = new ResizeObserver(() => measure())
    if (root.value) ro.observe(root.value)
    if (content.value) ro.observe(content.value)
  } else {
    window.addEventListener('resize', measure)
  }

  // Pause entirely while offscreen — zero work for lists below the fold.
  if (root.value) {
    stopObserving = observeIntersection(root.value, (entries) => {
      inView = entries[entries.length - 1].isIntersecting
      if (inView) schedule()
      else stop()
    })
  }

  if (!started) {
    delayTimer = setTimeout(() => {
      started = true
      schedule()
    }, props.delay)
  }
})

onBeforeUnmount(() => {
  mounted = false
  stop()
  clearWait()
  clearTimeout(delayTimer)
  syncWheel(false)
  ro?.disconnect()
  if (!ro) window.removeEventListener('resize', measure)
  stopObserving?.()
  stopObserving = undefined
})

watch([() => props.active, () => props.speed, () => props.hoverPause], syncFrame)
watch(() => props.wheel, syncWheel)

watch(
  [() => props.direction, () => props.force],
  ([direction], [previousDirection]) => {
    if (direction !== previousDirection) {
      progress = 0
      stop()
      clearWait()
    }
    measure()
  },
  { flush: 'post' }
)

/** 回到起点并清零轮数 */
function reset() {
  progress = 0
  loops = 0
  apply()
}

defineExpose({ reset })
</script>

<template>
  <div
    ref="root"
    class="sh-seamless-scroll"
    :class="`is-${direction}`"
    @mouseenter="onEnter"
    @mouseleave="onLeave"
  >
    <div ref="track" class="sh-seamless-scroll__track">
      <div ref="content" class="sh-seamless-scroll__content">
        <slot />
      </div>
      <!-- Clones that make the loop seamless; hidden from a11y tree -->
      <div v-for="i in copies" :key="i" class="sh-seamless-scroll__content" aria-hidden="true">
        <slot />
      </div>
    </div>
  </div>
</template>

<style scoped>
.sh-seamless-scroll {
  position: relative;
  width: 100%;
  height: 100%;
  overflow: hidden;
}

.sh-seamless-scroll__track {
  display: flex;
  flex-direction: column;
  will-change: transform;
}

.is-left .sh-seamless-scroll__track,
.is-right .sh-seamless-scroll__track {
  flex-direction: row;
  width: max-content;
  height: 100%;
}

.sh-seamless-scroll__content {
  flex: none;
}

.is-left .sh-seamless-scroll__content,
.is-right .sh-seamless-scroll__content {
  width: max-content;
}
</style>
