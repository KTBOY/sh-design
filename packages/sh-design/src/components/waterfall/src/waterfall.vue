<script setup lang="ts">
import {
  computed,
  nextTick,
  onActivated,
  onBeforeUnmount,
  onDeactivated,
  onMounted,
  ref,
  watch
} from 'vue'
import { waterfallProps, waterfallEmits, waterfallAnimateDefaults } from './waterfall'
import type { WaterfallItemData, WaterfallItemRect } from './waterfall'
import { collectViewportRects, createCellHeight, layoutItems } from './layout'
import { ShLazyImage } from '../../lazy-image'

defineOptions({ name: 'ShWaterfall' })

const props = defineProps(waterfallProps)
const emit = defineEmits(waterfallEmits)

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

// 自动续页需要数据进展、列表重置、重新接近底部或恢复可见。
let armed = true
let retryAvailable = false
let active = false
let lifecycle = 0

// ---------- 入场动画状态 ----------
// 动画不绑定在「节点挂载」上：虚拟列表在视口外 buffer 处就已创建节点，
// 挂载即播放的话，卡片滚进视口时动画早已结束（看起来就是没有动画）。
// 这里改为「跨入视口」才播：视口外的卡片先置 pending（opacity: 0），
// 进入视口时再挂动画类，并按滚动方向决定入场方向。

/** dir: 1 从下方入场（下滚）/ -1 从上方入场（上滚）/ 0 直接显示不播动画 */
interface EnterState {
  dir: 1 | -1 | 0
  delay: number
}

const STATIC_ENTER: EnterState = { dir: 0, delay: 0 }
/** 错峰延迟最多累加的卡片数，防止一次进入大量卡片时尾部等待过久 */
const STAGGER_LIMIT = 8

let enterMap = new Map<string | number, EnterState>()
/** once 用：记录曾经播过动画的 key（关闭时不记录，避免长列表堆积） */
let enterSeen = new Set<string | number>()
let scrollDown = true
let lastTop = 0
/** 首次测量只记录基准位置，不据此判定方向（window 模式下初始可能为负） */
let topInited = false
const enterVersion = ref(0)

/** animate 支持 boolean | 对象：归一为「开关 + 完整参数」两个派生状态 */
const animateOn = computed(() => props.animate !== false)
const animateOptions = computed(() => {
  const raw = props.animate
  return raw && typeof raw === 'object'
    ? { ...waterfallAnimateDefaults, ...raw }
    : waterfallAnimateDefaults
})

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
  void layoutVersion.value
  return buckets.flat()
})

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

/**
 * 同步可视卡片的入场状态：
 * 已入场的保持原状（避免视口边缘抖动导致反复重放），
 * 新跨入视口的按当前滚动方向入场并累加错峰延迟，
 * 移出渲染范围的直接剔除 → 下次回看重新入场。
 */
function syncEnter() {
  if (!animateOn.value) {
    if (enterMap.size) {
      enterMap = new Map()
      enterVersion.value++
    }
    return
  }
  const { stagger, once } = animateOptions.value
  const top = scrollTop.value
  const vh = viewHeight.value
  // 视口高度未测出时（父级未给高度等）不做 pending，避免卡片停在 opacity: 0
  const measured = vh > 0
  const dir = scrollDown ? 1 : -1
  const next = new Map<string | number, EnterState>()
  let batch = 0
  let dirty = false
  for (const r of visibleRects.value) {
    const key = keyOf(r.index)
    const prev = enterMap.get(key)
    if (prev) {
      next.set(key, prev)
      continue
    }
    if (once && enterSeen.has(key)) {
      next.set(key, STATIC_ENTER)
      dirty = true
      continue
    }
    // 与真实视口相交才算入场，只在 buffer 内的保持 pending
    if (measured && (r.y >= top + vh || r.y + r.height <= top)) continue
    if (once) enterSeen.add(key)
    next.set(key, {
      dir,
      delay: Math.min(batch++, STAGGER_LIMIT) * Math.max(0, stagger)
    })
    dirty = true
  }
  if (!dirty && next.size === enterMap.size) return
  enterMap = next
  enterVersion.value++
}

/** 卡片入场状态（读 enterVersion 建立响应式依赖） */
function enterOf(index: number): EnterState | undefined {
  void enterVersion.value
  return enterMap.get(keyOf(index))
}

function cardClass(index: number) {
  if (!animateOn.value) return null
  const state = enterOf(index)
  if (!state) return 'sh-waterfall__card--pending'
  return state.dir === 0 ? null : 'sh-waterfall__card--in'
}

function cardStyle(index: number) {
  if (!animateOn.value) return undefined
  const state = enterOf(index)
  if (!state || state.dir === 0) return undefined
  const { distance, duration } = animateOptions.value
  return {
    '--sh-waterfall-from': `${state.dir * distance}px`,
    '--sh-waterfall-duration': `${duration}ms`,
    animationDelay: state.delay ? `${state.delay}ms` : undefined
  }
}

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
  // 方向判定留 1px 死区，过滤回弹与亚像素抖动
  if (!topInited) {
    topInited = true
    lastTop = top
  } else if (Math.abs(top - lastTop) > 1) {
    scrollDown = top > lastTop
    lastTop = top
  }
  scrollTop.value = top
}

/**
 * 触发加载：force 来自底部哨兵（已判定进入视口），否则做几何兜底判断
 * （用于数据变化后「内容不足一屏」的自动续载）。
 */
function resetLoad() {
  armed = true
  retryAvailable = false
}

function remainingDistance() {
  return totalHeight.value - (scrollTop.value + viewHeight.value)
}

function maybeLoadMore(force = false, allowRetry = false) {
  // 容器不可见（keep-alive 失活 / 祖先 display:none）时宽度归 0，几何判定失真：
  // 若照常消耗 armed 派发 load-more，父组件多半会忽略（如自身带失活守卫），
  // 而 loading / items 均不变 → armed 再也无法复位，恢复可见后触底永久失效。
  // 故不可见时直接跳过、保持 armed 原状，待重新可见（ResizeObserver / onActivated）再评估。
  if (!active || !container.value?.clientWidth || !viewWidth.value) return
  if (props.loading || props.finished || (!armed && !(allowRetry && retryAvailable))) return
  if (!force && remainingDistance() > props.threshold) return
  armed = false
  retryAvailable = false
  emit('load-more')
}

let loadCheckQueued = false
function queueLoadCheck() {
  if (!active || loadCheckQueued) return
  loadCheckQueued = true
  const scheduledLifecycle = lifecycle
  nextTick(() => {
    if (lifecycle !== scheduledLifecycle) return
    loadCheckQueued = false
    updateScrollState()
    maybeLoadMore()
  })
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
    // 滚动即「用户正在接近底部」的信号，补一次非强制触底复查：
    // 覆盖哨兵一直停在视口内、IntersectionObserver 不再产生新交叉边的场景，
    // 让「滚到底」始终是一条可用的触发通道（armed + remain 双重去重，不会级联）
    if (container.value?.clientWidth && remainingDistance() > props.threshold) resetLoad()
    else maybeLoadMore()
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

// ---------- 触底加载：IntersectionObserver 哨兵，与滚动来源解耦 ----------
let loadIo: IntersectionObserver | null = null
function bindLoadObserver() {
  loadIo?.disconnect()
  loadIo = null
  if (!sentinel.value || typeof IntersectionObserver !== 'function') return
  const observer = new IntersectionObserver(
    (entries) => {
      if (loadIo !== observer || !container.value?.clientWidth) return
      updateScrollState()
      if (entries.some((e) => e.isIntersecting)) maybeLoadMore(true)
      else if (remainingDistance() > props.threshold) resetLoad()
    },
    {
      root: props.scroller === 'self' ? container.value : null,
      rootMargin: `0px 0px ${Math.max(0, props.threshold)}px 0px`
    }
  )
  loadIo = observer
  observer.observe(sentinel.value)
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
    if (replaced) enterSeen = new Set()
    // 空页常用 items = [...items, ...page]，引用改变不等于取得进展。
    const identity = (item: WaterfallItemData) =>
      typeof item === 'string' ? item : (item?.[props.itemKey] ?? item?.[props.srcKey])
    if (
      len !== oldLen ||
      (!armed &&
        replaced &&
        len > 0 &&
        list.some((item, i) => identity(item) !== identity(oldList[i])))
    )
      resetLoad()
    if (replaced || len < laidCount || cols !== oldCols || options !== oldOptions || sizeChanged)
      rebuild()
    else if (len > laidCount) appendLayout(laidCount)
    else return
    queueLoadCheck()
  }
)

// 无数据进展的加载结束只允许主动重试，避免短列表自动空转。
watch(
  [() => props.loading, () => props.finished],
  ([loading, finished], [wasLoading, wasFinished]) => {
    if (wasFinished && !finished) resetLoad()
    if (loading || finished) return
    if (wasLoading && !armed) retryAvailable = true
    queueLoadCheck()
  }
)

// 滚动模式切换 → 重新绑定监听与哨兵
watch([() => props.scroller, () => props.threshold], () => {
  if (!active) return
  cancelScrollFrame()
  bindScroll()
  bindLoadObserver()
  queueLoadCheck()
})

// 同一轮布局、视口与开关变化只同步一次。关闭动画时不订阅滚动位置。
watch(
  [
    () => (animateOn.value ? visibleRects.value : undefined),
    () => (animateOn.value ? scrollTop.value : undefined),
    () => (animateOn.value ? viewHeight.value : undefined),
    () => (animateOn.value ? props.itemKey : undefined)
  ],
  syncEnter
)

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
    resetLoad()
    queueLoadCheck()
  } else if (el.clientWidth !== viewWidth.value) {
    const timer = setTimeout(() => {
      if (resizeTimer !== timer) return
      resizeTimer = undefined
      const previousColWidth = colWidth.value
      measure()
      if (colWidth.value !== previousColWidth) rebuild()
      queueLoadCheck()
    }, 120)
    resizeTimer = timer
  } else {
    updateScrollState()
    maybeLoadMore()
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
  resetLoad()
  bindScroll()
  bindLoadObserver()
  queueLoadCheck()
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
  lifecycle++
  loadCheckQueued = false
  ro?.disconnect()
  ro = null
  loadIo?.disconnect()
  loadIo = null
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
  check: () => {
    updateScrollState()
    maybeLoadMore(false, true)
  }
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
      <slot v-else name="empty">{{ emptyText }}</slot>
    </div>

    <template v-else>
      <!-- 内容区：显式高度撑开滚动条，卡片绝对定位 + translate3d（GPU 合成） -->
      <div class="sh-waterfall__body" :style="{ height: `${totalHeight}px` }">
        <div
          v-for="rect in visibleRects"
          :key="keyOf(rect.index)"
          class="sh-waterfall__item"
          :style="{
            width: `${rect.width}px`,
            height: `${rect.height}px`,
            transform: `translate3d(${rect.x}px, ${rect.y}px, 0)`
          }"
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
