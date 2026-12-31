<script setup lang="ts">
import {
  computed,
  getCurrentInstance,
  onActivated,
  onBeforeUnmount,
  onDeactivated,
  onMounted,
  ref,
  watch
} from 'vue'
import { useShConfig } from '../../../config'
import { waterfallProps, waterfallEmits } from './waterfall'
import { useWaterfallEnter } from './use-waterfall-enter'
import { useWaterfallPagination } from './use-waterfall-pagination'
import type { WaterfallItemData, WaterfallItemRect } from './waterfall'
import { collectViewportRects, createCellHeight, layoutItems } from './layout'
import { ShLazyImage } from '../../lazy-image'

defineOptions({ name: 'ShWaterfall' })

const props = defineProps(waterfallProps)
const emit = defineEmits(waterfallEmits)
const { messages, locale } = useShConfig()
const instance = getCurrentInstance()

// Only an omitted binding uses the locale, even if the supplied text equals
// the original Chinese prop default. Raw vnode bindings are not reactive.
function resolvedEmptyText() {
  const raw = instance?.vnode.props
  return raw?.emptyText === undefined && raw?.['empty-text'] === undefined
    ? messages.value.empty
    : props.emptyText
}

const container = ref<HTMLElement | null>(null)
const sentinel = ref<HTMLElement | null>(null)

// 视口与滚动状态（经 rAF 节流后写入）。
// window 模式下 scrollTop 为「视口顶到内容区顶」的距离（可为负）。
const viewWidth = ref(0)
const viewHeight = ref(0)
const scrollTop = ref(0)

// 布局结果存普通数组（绕开深层响应式），仅以 layoutVersion 通知视图更新。
// buckets[c] 为第 c 列的矩形列表，列内 y 与 y+h 均单调递增 → 可二分定位可视区。
let buckets: WaterfallItemRect[][] = []
let colHeights: number[] = []
let laidCount = 0
const layoutVersion = ref(0)
const totalHeight = ref(0)

let active = false

// 服务端与客户端首帧都没有容器尺寸。非虚拟列表先按数据顺序输出，测量前不消费入场状态。
const initialFlow = computed(() => !props.virtual && !viewWidth.value)

const colWidth = computed(() => {
  const n = Math.max(1, props.cols)
  return Math.max(0, Math.floor((viewWidth.value - props.gap * (n - 1)) / n))
})

const layoutOptions = computed(() => ({
  layout: props.layout,
  gap: props.gap,
  gridRatio: props.gridRatio,
  extraHeight: props.extraHeight,
  widthKey: props.widthKey,
  heightKey: props.heightKey,
  ratios: [...props.ratios]
}))

/** 增量布局：只为新增数据计算位置，已有卡片不动 */
function appendLayout(from: number) {
  const items = props.items
  totalHeight.value = layoutItems(
    items,
    from,
    layoutOptions.value,
    colWidth.value,
    buckets,
    colHeights
  )
  laidCount = items.length
  layoutVersion.value++
}

/** 全量重排（数据重置 / 列数、间距、容器宽度变化） */
function rebuild() {
  const n = Math.max(1, props.cols)
  buckets = Array.from({ length: n }, () => [])
  colHeights = new Array(n).fill(0)
  appendLayout(0)
}

let viewportCache: WaterfallItemRect[] = []
const viewportRects = computed(() => {
  void layoutVersion.value
  const start = scrollTop.value - props.buffer
  const end = scrollTop.value + viewHeight.value + props.buffer
  viewportCache = collectViewportRects(buckets, start, end, viewportCache)
  return viewportCache
})

const visibleRects = computed(() => {
  if (props.virtual) return viewportRects.value
  if (initialFlow.value) {
    // 与实测布局共用同一组 keyed 节点，水合后只更新位置与插槽尺寸。
    return props.items.map((_, index) => ({ index, x: 0, y: 0, width: 0, height: 0 }))
  }
  void layoutVersion.value
  return buckets.flat()
})

function itemStyle(rect: WaterfallItemRect) {
  if (initialFlow.value) return { position: 'static' as const }
  return {
    width: `${rect.width}px`,
    height: `${rect.height}px`,
    transform: `translate3d(${rect.x}px, ${rect.y}px, 0)`,
    // 首次定位时只播卡片入场，避免所有占位节点从原点一起移动。
    transition: !props.virtual && layoutVersion.value === 1 ? 'none' : undefined
  }
}

// 只订阅视口及缓冲区内卡片的有效高度。滚动进入新范围时也会核对布局。
const visibleSizeChanged = computed(() => {
  const options = layoutOptions.value
  if (options.layout !== 'waterfall') return false
  const rects = viewportRects.value
  if (!rects.length) return false
  const heightOf = createCellHeight(options, rects[0].width)
  const items = props.items
  return rects.some((rect) => heightOf(items[rect.index], rect.index) !== rect.height)
})

/** 同步视口尺寸与滚动位置（self 读容器，window 读 getBoundingClientRect） */
function updateScrollState() {
  const el = container.value
  if (!el) return
  let top: number
  if (props.scroller === 'self') {
    top = el.scrollTop
    viewHeight.value = el.clientHeight
  } else {
    top = -el.getBoundingClientRect().top
    viewHeight.value = window.innerHeight
  }
  updateDirection(top)
  scrollTop.value = top
}

// ---------- 滚动监听（驱动虚拟列表），rAF 节流一帧一算 ----------
let rafId: number | null = null
function onScroll() {
  if (!active || rafId !== null) return
  const frame = requestAnimationFrame(() => {
    if (rafId !== frame) return
    rafId = null
    updateScrollState()
    emit('scroll', { scrollTop: scrollTop.value })
    pagination.onScroll()
  })
  rafId = frame
}

function cancelScrollFrame() {
  if (rafId === null) return
  cancelAnimationFrame(rafId)
  rafId = null
}

let scrollTarget: HTMLElement | Window | null = null
function bindScroll() {
  unbindScroll()
  if (props.scroller === 'self') {
    scrollTarget = container.value
    scrollTarget?.addEventListener('scroll', onScroll, { passive: true })
  } else {
    // capture 捕获任意祖先滚动容器的 scroll 事件（scroll 不冒泡）
    scrollTarget = window
    window.addEventListener('scroll', onScroll, { passive: true, capture: true })
  }
}
function unbindScroll() {
  if (!scrollTarget) return
  if (scrollTarget === window) {
    window.removeEventListener('scroll', onScroll, { capture: true })
  } else {
    scrollTarget.removeEventListener('scroll', onScroll)
  }
  scrollTarget = null
}

function srcOf(item: WaterfallItemData): string {
  if (typeof item === 'string') return item
  return item ? String(item[props.srcKey] ?? '') : ''
}

function keyOf(index: number): string | number {
  const item = props.items[index]
  if (item && typeof item === 'object' && item[props.itemKey] != null) {
    return item[props.itemKey] as string | number
  }
  return index
}

function onItemClick(index: number) {
  emit('item-click', { item: props.items[index], index })
}

function onItemKeydown(event: KeyboardEvent, index: number) {
  if (event.target !== event.currentTarget || event.defaultPrevented || event.isComposing) return
  if (event.altKey || event.ctrlKey || event.metaKey) return
  if (event.key !== 'Enter' && event.key !== ' ') return
  event.preventDefault()
  if (!event.repeat) onItemClick(index)
}

function itemButtonAttrs(index: number) {
  // 声明过的 emits 监听器不会出现在 $attrs 中。自定义卡片自行管理可聚焦元素。
  const raw = instance?.vnode.props
  if (instance?.slots.item || !(raw?.onItemClick || raw?.['onItem-click'] || raw?.onItemClickOnce))
    return
  const item = props.items[index]
  const alt = typeof item === 'object' && typeof item?.alt === 'string' ? item.alt.trim() : ''
  return {
    role: 'button',
    tabindex: 0,
    'aria-label': alt || (locale.value === 'en-US' ? `Image ${index + 1}` : `图片 ${index + 1}`),
    onKeydown: (event: KeyboardEvent) => onItemKeydown(event, index)
  }
}

// 读取同一轮最终输入：布局变化优先，稳定布局下才能直接复用列桶追加。
watch(
  [
    () => props.items,
    () => props.items.length,
    () => props.cols,
    layoutOptions,
    visibleSizeChanged
  ],
  ([list, len, cols, options, sizeChanged], [oldList, oldLen, oldCols, oldOptions]) => {
    const replaced = list !== oldList
    if (replaced) resetSeen()
    pagination.onItemsChange(list, oldList, oldLen)
    if (replaced || len < laidCount || cols !== oldCols || options !== oldOptions || sizeChanged)
      rebuild()
    else if (len > laidCount) appendLayout(laidCount)
    else return
    pagination.queueCheck()
  }
)

const pagination = useWaterfallPagination(props, {
  container,
  sentinel,
  viewWidth,
  isActive: () => active,
  remainingDistance: () => totalHeight.value - (scrollTop.value + viewHeight.value),
  updateScrollState,
  loadMore: () => emit('load-more')
})

// 滚动模式切换 → 重新绑定监听与哨兵
watch([() => props.scroller, () => props.threshold], () => {
  if (!active) return
  cancelScrollFrame()
  bindScroll()
  pagination.observe()
  pagination.queueCheck()
})

const { animateOn, cardClass, cardStyle, updateDirection, resetSeen } = useWaterfallEnter(props, {
  initialFlow,
  visibleRects,
  viewHeight,
  scrollTop,
  keyOf
})

function measure() {
  const el = container.value
  if (!el) return
  viewWidth.value = el.clientWidth
  updateScrollState()
}

let ro: ResizeObserver | null = null
let resizeTimer: ReturnType<typeof setTimeout> | undefined

function cancelResize() {
  clearTimeout(resizeTimer)
  resizeTimer = undefined
}

function onResize() {
  const el = container.value
  if (!active || !el) return
  cancelResize()
  if (!el.clientWidth) {
    measure()
    return
  }
  if (!viewWidth.value) {
    measure()
    rebuild()
    pagination.reset()
    pagination.queueCheck()
  } else if (el.clientWidth !== viewWidth.value) {
    const timer = setTimeout(() => {
      if (resizeTimer !== timer) return
      resizeTimer = undefined
      const previousColWidth = colWidth.value
      measure()
      if (colWidth.value !== previousColWidth) rebuild()
      pagination.queueCheck()
    }, 120)
    resizeTimer = timer
  } else {
    pagination.check()
  }
}

function onWindowResize() {
  if (!ro) onResize()
  if (props.scroller === 'window') onScroll()
}

function activate() {
  if (active) return
  active = true
  measure()
  rebuild()
  pagination.reset()
  bindScroll()
  pagination.observe()
  pagination.queueCheck()
  if (container.value && typeof ResizeObserver === 'function') {
    const observer = new ResizeObserver(() => {
      if (ro === observer) onResize()
    })
    ro = observer
    observer.observe(container.value)
  }
  window.addEventListener('resize', onWindowResize, { passive: true })
}

function deactivate() {
  if (!active) return
  active = false
  pagination.stop()
  ro?.disconnect()
  ro = null
  unbindScroll()
  window.removeEventListener('resize', onWindowResize)
  cancelScrollFrame()
  cancelResize()
}

onMounted(activate)
onActivated(activate)
onDeactivated(deactivate)
onBeforeUnmount(deactivate)

defineExpose({
  /** 手动全量重排 */
  relayout: () => {
    measure()
    rebuild()
  },
  /** 滚动到指定位置（如切换分类后回顶）。window 模式请直接操作页面滚动 */
  scrollTo: (top: number, smooth = false) => {
    container.value?.scrollTo({ top, behavior: smooth ? 'smooth' : 'auto' })
  },
  /** 主动检查是否需要触发 load-more */
  check: () => pagination.check(true)
})
</script>

<template>
  <div
    ref="container"
    class="sh-waterfall"
    :class="{ 'sh-waterfall--window': scroller === 'window', 'sh-waterfall--animate': animateOn }"
  >
    <!-- 空状态 / 首次加载 -->
    <div v-if="!items.length" class="sh-waterfall__empty">
      <span v-if="loading" class="sh-waterfall__spinner" />
      <slot v-else name="empty">{{ resolvedEmptyText() }}</slot>
    </div>

    <template v-else>
      <!-- 内容区：显式高度撑开滚动条，卡片绝对定位 + translate3d（GPU 合成） -->
      <div
        class="sh-waterfall__body"
        :style="initialFlow ? undefined : { height: `${totalHeight}px` }"
      >
        <div
          v-for="rect in visibleRects"
          :key="keyOf(rect.index)"
          class="sh-waterfall__item"
          :style="itemStyle(rect)"
          v-bind="itemButtonAttrs(rect.index)"
          @click="onItemClick(rect.index)"
        >
          <!-- 入场动画作用在内层，不与外层定位 transform 冲突 -->
          <div
            class="sh-waterfall__card"
            :class="cardClass(rect.index)"
            :style="cardStyle(rect.index)"
          >
            <slot
              name="item"
              :item="items[rect.index]"
              :index="rect.index"
              :width="rect.width"
              :height="rect.height"
            >
              <ShLazyImage
                :src="srcOf(items[rect.index])"
                lazy="observer"
                :root-margin="`${buffer}px`"
                fit="cover"
                :radius="radius"
              />
            </slot>
          </div>
        </div>
      </div>

      <!-- 底部状态：业务提供 #footer 即常驻渲染，loading/finished 透传给业务自行展示 -->
      <div v-if="$slots.footer" class="sh-waterfall__footer">
        <slot name="footer" :loading="loading" :finished="finished" />
      </div>
    </template>

    <!-- 触底哨兵：进入视口即触发 load-more（IntersectionObserver） -->
    <div ref="sentinel" class="sh-waterfall__sentinel" aria-hidden="true" />
  </div>
</template>

<style scoped>
.sh-waterfall {
  position: relative;
  width: 100%;
  height: 100%;
  overflow-x: hidden;
  overflow-y: auto;
  /* 预留滚动条位置，防止滚动条出现/消失导致列宽跳变 */
  scrollbar-gutter: stable;
  -webkit-overflow-scrolling: touch;
}

/* window 模式：自身不滚动，高度由内容自然撑开，跟随页面/祖先容器滚动 */
.sh-waterfall--window {
  height: auto;
  overflow: visible;
  scrollbar-gutter: auto;
}

.sh-waterfall__body {
  position: relative;
  width: 100%;
}

.sh-waterfall__item {
  position: absolute;
  top: 0;
  left: 0;
  box-sizing: border-box;
  overflow: hidden;
}

.sh-waterfall__item[role='button']:focus-visible {
  outline: 2px solid var(--sh-color-primary);
  outline-offset: -3px;
}

.sh-waterfall__item[role='button']:focus-visible::after {
  content: '';
  position: absolute;
  inset: 3px;
  border: 1px solid var(--sh-color-white);
  box-shadow: 0 0 0 2px var(--sh-color-primary);
  pointer-events: none;
}

.sh-waterfall__card {
  width: 100%;
  height: 100%;
}

/* 已创建但尚未进入视口的卡片：先藏起来，跨入视口时才播入场动画 */
.sh-waterfall--animate .sh-waterfall__card--pending {
  opacity: 0;
}

/*
 * 入场动画：位移方向由 --sh-waterfall-from 决定（下滚为正 → 从下方滑入，
 * 上滚为负 → 从上方滑入）；fill-mode: both 保证错峰延迟期间保持起始态。
 */
.sh-waterfall--animate .sh-waterfall__card--in {
  will-change: transform, opacity;
  animation: sh-waterfall-in var(--sh-waterfall-duration, 460ms) cubic-bezier(0.21, 1.02, 0.28, 1)
    both;
}

/* 列数/布局切换时已有卡片平滑归位 */
.sh-waterfall--animate .sh-waterfall__item {
  transition:
    transform 0.3s ease,
    width 0.3s ease,
    height 0.3s ease;
}

.sh-waterfall__sentinel {
  width: 100%;
  height: 1px;
  margin-top: -1px;
  pointer-events: none;
}

.sh-waterfall__footer,
.sh-waterfall__empty {
  display: flex;
  gap: 8px;
  align-items: center;
  justify-content: center;
  padding: 14px 0;
  font-size: var(--sh-font-size-sm);
  color: var(--sh-color-text-secondary);
}

.sh-waterfall__empty {
  padding: 48px 0;
}

.sh-waterfall__spinner {
  width: 14px;
  height: 14px;
  border: 2px solid var(--sh-color-border);
  border-top-color: var(--sh-color-primary);
  border-radius: 50%;
  animation: sh-waterfall-spin 0.8s linear infinite;
}

@keyframes sh-waterfall-in {
  0% {
    opacity: 0;
    transform: translate3d(0, var(--sh-waterfall-from, 80px), 0) scale(0.92);
  }
  60% {
    opacity: 1;
  }
  100% {
    opacity: 1;
    transform: translate3d(0, 0, 0) scale(1);
  }
}

@keyframes sh-waterfall-spin {
  to {
    transform: rotate(360deg);
  }
}

/* 尊重系统「减少动态效果」偏好：直接显示，不做入场位移 */
@media (prefers-reduced-motion: reduce) {
  .sh-waterfall--animate .sh-waterfall__card--pending {
    opacity: 1;
  }

  .sh-waterfall--animate .sh-waterfall__card--in,
  .sh-waterfall--animate .sh-waterfall__item {
    animation: none;
    transition: none;
  }
}
</style>
