import { nextTick, watch, type Ref } from 'vue'
import type { WaterfallItemData, WaterfallProps } from './waterfall'

interface PaginationContext {
  container: Ref<HTMLElement | null>
  sentinel: Ref<HTMLElement | null>
  viewWidth: Ref<number>
  isActive: () => boolean
  remainingDistance: () => number
  updateScrollState: () => void
  loadMore: () => void
}

type PaginationProps = Pick<
  WaterfallProps,
  'loading' | 'finished' | 'threshold' | 'scroller' | 'itemKey' | 'srcKey'
>

/** 滚动、哨兵和布局变化共用触底锁，无数据进展时只允许主动重试。 */
export function useWaterfallPagination(
  props: PaginationProps,
  {
    container,
    sentinel,
    viewWidth,
    isActive,
    remainingDistance,
    updateScrollState,
    loadMore
  }: PaginationContext
) {
  let armed = true
  let retryAvailable = false
  let lifecycle = 0
  let loadCheckQueued = false
  let loadIo: IntersectionObserver | null = null

  function reset() {
    armed = true
    retryAvailable = false
  }

  function identity(item: WaterfallItemData) {
    return typeof item === 'string' ? item : (item?.[props.itemKey] ?? item?.[props.srcKey])
  }

  function onItemsChange(list: WaterfallItemData[], oldList: WaterfallItemData[], oldLen: number) {
    // 空页常用 items = [...items, ...page]，引用改变不等于取得进展。
    if (
      list.length !== oldLen ||
      (!armed &&
        list !== oldList &&
        list.some((item, i) => identity(item) !== identity(oldList[i])))
    )
      reset()
  }

  function maybeLoadMore(force = false, allowRetry = false) {
    // 隐藏时几何判定失真，不能消耗触底锁，否则恢复可见后可能无法续载。
    if (!isActive() || !container.value?.clientWidth || !viewWidth.value) return
    if (props.loading || props.finished || (!armed && !(allowRetry && retryAvailable))) return
    if (!force && remainingDistance() > props.threshold) return
    armed = false
    retryAvailable = false
    loadMore()
  }

  function check(allowRetry = false) {
    updateScrollState()
    maybeLoadMore(false, allowRetry)
  }

  function queueCheck() {
    if (!isActive() || loadCheckQueued) return
    loadCheckQueued = true
    const scheduledLifecycle = lifecycle
    nextTick(() => {
      if (lifecycle !== scheduledLifecycle) return
      loadCheckQueued = false
      check()
    })
  }

  function onScroll() {
    // 哨兵长期停在视口内时没有新的交叉边，滚动路径也需要补查。
    if (container.value?.clientWidth && remainingDistance() > props.threshold) reset()
    else maybeLoadMore()
  }

  function observe() {
    loadIo?.disconnect()
    loadIo = null
    if (!sentinel.value || typeof IntersectionObserver !== 'function') return
    const observer = new IntersectionObserver(
      (entries) => {
        if (loadIo !== observer || !container.value?.clientWidth) return
        updateScrollState()
        if (entries.some((e) => e.isIntersecting)) maybeLoadMore(true)
        else if (remainingDistance() > props.threshold) reset()
      },
      {
        root: props.scroller === 'self' ? container.value : null,
        rootMargin: `0px 0px ${Math.max(0, props.threshold)}px 0px`
      }
    )
    loadIo = observer
    observer.observe(sentinel.value)
  }

  function stop() {
    lifecycle++
    loadCheckQueued = false
    loadIo?.disconnect()
    loadIo = null
  }

  // 无数据进展的加载结束只允许主动重试，避免短列表自动空转。
  watch(
    [() => props.loading, () => props.finished],
    ([loading, finished], [wasLoading, wasFinished]) => {
      if (wasFinished && !finished) reset()
      if (loading || finished) return
      if (wasLoading && !armed) retryAvailable = true
      queueCheck()
    }
  )

  return { reset, onItemsChange, check, queueCheck, onScroll, observe, stop }
}
