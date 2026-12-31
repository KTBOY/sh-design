import { computed, ref, watchEffect, type ComputedRef, type Ref } from 'vue'
import { waterfallAnimateDefaults } from './waterfall'
import type { WaterfallItemRect, WaterfallProps } from './waterfall'

interface EnterContext {
  initialFlow: ComputedRef<boolean>
  visibleRects: ComputedRef<WaterfallItemRect[]>
  viewHeight: Ref<number>
  scrollTop: Ref<number>
  keyOf: (index: number) => string | number
}

/** dir: 1 从下方入场（下滚）/ -1 从上方入场（上滚）/ 0 直接显示不播动画 */
interface EnterState {
  dir: 1 | -1 | 0
  delay: number
}

const STATIC_ENTER: EnterState = { dir: 0, delay: 0 }
/** 错峰延迟最多累加的卡片数，防止一次进入大量卡片时尾部等待过久 */
const STAGGER_LIMIT = 8

/** 缓冲区内的卡片已挂载，直到进入真实视口才开始动画。 */
export function useWaterfallEnter(
  props: Pick<WaterfallProps, 'animate' | 'virtual'>,
  { initialFlow, visibleRects, viewHeight, scrollTop, keyOf }: EnterContext
) {
  const enterVersion = ref(0)
  let enterMap = new Map<string | number, EnterState>()
  const enterSeen = new Set<string | number>()
  let scrollDown = true
  let lastTop: number | undefined

  const animateOn = computed(
    () => props.animate !== false && (props.virtual || (!initialFlow.value && viewHeight.value > 0))
  )
  const animateOptions = computed(() => {
    const raw = props.animate
    return raw && typeof raw === 'object'
      ? { ...waterfallAnimateDefaults, ...raw }
      : waterfallAnimateDefaults
  })

  function updateDirection(top: number) {
    // 首次测量页内位置可能为负，之后保留 1px 死区过滤回弹和亚像素抖动。
    if (lastTop === undefined) lastTop = top
    else if (Math.abs(top - lastTop) > 1) {
      scrollDown = top > lastTop
      lastTop = top
    }
  }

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

  // 复用入场遍历时读取的真实 key，原地换项即使尺寸不变也会同步。
  // 虚拟模式只跟踪渲染范围，关闭动画时不订阅列表与滚动位置。
  watchEffect(syncEnter)

  return { animateOn, cardClass, cardStyle, updateDirection, resetSeen: () => enterSeen.clear() }
}
