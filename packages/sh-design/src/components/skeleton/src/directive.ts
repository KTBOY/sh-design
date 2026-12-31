import type { Directive } from 'vue'
import { createDeepSkeleton } from './deep-skeleton'

/** v-skeleton 的对象形式参数 */
export interface SkeletonDirectiveValue {
  /** 设为 false 关闭微光动画 */
  animated?: boolean
  /** 深度模式：测量真实文本行、图片与有尺寸的空元素，不改变内容布局 */
  deep?: boolean
}

type SkeletonMode = 'sh-skeleton-mask' | 'sh-skeleton-deep'

interface SkeletonState {
  mode: SkeletonMode
  position: string
  positionPriority: string
  positioned: boolean
  deep?: ReturnType<typeof createDeepSkeleton>
  restoreInteraction?: () => void
}

const states = new WeakMap<HTMLElement, SkeletonState>()

function restoreAttribute(el: Element, name: string, previous: string | null) {
  if (previous === null) el.removeAttribute(name)
  else el.setAttribute(name, previous)
}

// Older browsers have no native inert. Exclude dynamic controls from Tab order and
// give a moved control its original tabindex back as soon as it leaves the host.
function suppressTabStops(host: HTMLElement) {
  const selector =
    'a[href],area[href],button,input,select,textarea,summary,iframe,object,embed,audio[controls],video[controls],[contenteditable],[tabindex]'
  const previous = new Map<Element, string | null>()
  const hidden = host.getAttribute('aria-hidden')
  host.setAttribute('aria-hidden', 'true')
  function skip(el: Element) {
    const index = el.getAttribute('tabindex')
    if (index === '-1') return
    previous.set(el, index)
    el.setAttribute('tabindex', '-1')
  }
  function sync() {
    for (const [el, index] of previous) {
      if (host.contains(el)) continue
      restoreAttribute(el, 'tabindex', index)
      previous.delete(el)
    }
    if (host.matches(selector)) skip(host)
    host.querySelectorAll(selector).forEach(skip)
  }
  sync()
  const observer = typeof MutationObserver === 'function' ? new MutationObserver(sync) : undefined
  observer?.observe(host, {
    childList: true,
    subtree: true,
    attributeFilter: ['tabindex', 'href', 'contenteditable', 'controls']
  })
  return () => {
    observer?.disconnect()
    for (const [el, index] of previous) restoreAttribute(el, 'tabindex', index)
    restoreAttribute(host, 'aria-hidden', hidden)
  }
}

function suspendInteraction(host: HTMLElement) {
  const inert = host.getAttribute('inert')
  const busy = host.getAttribute('aria-busy')
  const focused = host.ownerDocument.activeElement
  if (focused && host.contains(focused)) (focused as HTMLElement).blur?.()
  host.setAttribute('aria-busy', 'true')
  host.toggleAttribute('inert', true)
  const restoreTabStops = typeof host.inert === 'boolean' ? undefined : suppressTabStops(host)

  // Native inert blocks user input but not synthetic clicks or keyboard events.
  const events = [
    'click',
    'auxclick',
    'dblclick',
    'keydown',
    'keyup',
    'beforeinput',
    'submit',
    'focus'
  ]
  function block(event: Event) {
    if (event.type === 'focus') (event.target as HTMLElement).blur?.()
    if (event.cancelable) event.preventDefault()
    event.stopImmediatePropagation()
  }
  for (const name of events) host.addEventListener(name, block, true)
  return () => {
    for (const name of events) host.removeEventListener(name, block, true)
    restoreTabStops?.()
    restoreAttribute(host, 'inert', inert)
    restoreAttribute(host, 'aria-busy', busy)
  }
}

/** 关闭或切换模式时释放测量资源，并还原指令补充的定位。 */
function clear(el: HTMLElement) {
  const state = states.get(el)
  if (!state) return

  state.deep?.stop()
  state.restoreInteraction?.()
  el.classList.remove(state.mode, `${state.mode}--static`)
  if (state.positioned) {
    if (state.position) {
      el.style.setProperty('position', state.position, state.positionPriority)
    } else {
      el.style.removeProperty('position')
    }
  }
  states.delete(el)
}

/** 每次更新读取选项值，而非比较对象引用，兼容同一对象内的字段更新。 */
function apply(
  el: HTMLElement,
  value: boolean | SkeletonDirectiveValue | undefined,
  deep: boolean
) {
  if (!value) {
    clear(el)
    return
  }

  const options = typeof value === 'object' ? value : undefined
  const requestedDeep = !!(deep || options?.deep)
  const canMeasure = requestedDeep && typeof ResizeObserver === 'function'
  const mode: SkeletonMode = canMeasure ? 'sh-skeleton-deep' : 'sh-skeleton-mask'
  let state = states.get(el)
  if (state && (state.mode !== mode || !!state.restoreInteraction !== requestedDeep)) {
    clear(el)
    state = undefined
  }

  if (!state) {
    state = {
      mode,
      position: el.style.getPropertyValue('position'),
      positionPriority: el.style.getPropertyPriority('position'),
      positioned: false,
      restoreInteraction: requestedDeep ? suspendInteraction(el) : undefined
    }
    states.set(el, state)
  }
  if (getComputedStyle(el).position === 'static' && (canMeasure || !el.style.position)) {
    state.positioned = true
    el.style.setProperty('position', 'relative', mode === 'sh-skeleton-deep' ? 'important' : '')
  }
  if (!el.classList.contains(mode)) el.classList.add(mode)
  if (mode === 'sh-skeleton-deep' && !state.deep) state.deep = createDeepSkeleton(el)

  const staticClass = `${mode}--static`
  const isStatic = options?.animated === false
  if (el.classList.contains(staticClass) !== isStatic) el.classList.toggle(staticClass, isStatic)
}

/**
 * 骨架屏指令：加载期间骨架化现有元素，不复制、搬移或包裹真实节点。
 *
 * 默认模式保留整块微光遮罩；`.deep` 或对象参数 `deep: true` 则在加载期间
 * 按真实文本行与元素尺寸测量，在独立绘制层显示骨架。可在真实节点上添加
 * data-sh-skeleton-group / data-sh-skeleton-width / data-sh-skeleton-height 提示。
 *
 * @example
 * ```vue
 * <div v-skeleton="loading">异步内容……</div>
 * <div v-skeleton.deep="loading">头像 + 文字的复杂卡片</div>
 * <div v-skeleton="loading && { animated: false, deep: true }">关闭动画 + 深度模式</div>
 * ```
 */
export const vSkeleton: Directive<HTMLElement, boolean | SkeletonDirectiveValue | undefined> = {
  // Vue 在渲染时追踪这两个选项字段，同引用的响应式对象也能触发 updated。
  deep: true,
  mounted(el, { value, modifiers }) {
    apply(el, value, !!modifiers.deep)
  },
  updated(el, { value, modifiers }) {
    apply(el, value, !!modifiers.deep)
  },
  beforeUnmount(el) {
    clear(el)
  }
}

export type SkeletonDirective = typeof vSkeleton
