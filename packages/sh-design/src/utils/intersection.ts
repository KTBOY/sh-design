type IntersectionCallback = (entries: IntersectionObserverEntry[]) => void

interface Subscription {
  callback: IntersectionCallback
}

interface ObservedTarget {
  observedAt: number
  subscriptions: Set<Subscription>
}

interface ObserverPool {
  root: IntersectionObserverInit['root']
  key: string
  observer: IntersectionObserver
  targets: Map<Element, ObservedTarget>
}

const poolsByDocument = new WeakMap<object, Set<ObserverPool>>()

function optionsKey(options: IntersectionObserverInit) {
  const margin = (options.rootMargin ?? '0px').trim().split(/\s+/)
  const [top, right = top, bottom = top, left = right] = margin
  const normalizedMargin = margin.length <= 4 ? [top, right, bottom, left] : margin
  const threshold = options.threshold ?? 0
  const thresholds =
    typeof threshold === 'number' ? [threshold] : [...threshold].sort((a, b) => a - b)
  return `${normalizedMargin.join(' ')}|${thresholds.length ? thresholds.join(',') : '0'}`
}

function deliver(entries: IntersectionObserverEntry[], targets: Map<Element, ObservedTarget>) {
  const batches = new Map<ObservedTarget, IntersectionObserverEntry[]>()
  for (const entry of entries) {
    const target = targets.get(entry.target)
    if (!target || entry.time < target.observedAt) continue
    const batch = batches.get(target)
    if (batch) batch.push(entry)
    else batches.set(target, [entry])
  }

  const deliveries = [...batches].map(([target, batch]) => ({
    target,
    batch,
    subscriptions: [...target.subscriptions]
  }))
  for (const { target, batch, subscriptions } of deliveries) {
    for (const subscription of subscriptions) {
      if (!target.subscriptions.has(subscription)) continue
      try {
        subscription.callback(batch)
      } catch (error) {
        if (typeof globalThis.reportError === 'function') globalThis.reportError(error)
        else
          queueMicrotask(() => {
            throw error
          })
      }
    }
  }
}

/** Observe one target using its document's observer pool. The returned function owns the subscription. */
export function observeIntersection(
  target: Element,
  callback: IntersectionCallback,
  options: IntersectionObserverInit = {}
): (() => void) | undefined {
  const doc = target.ownerDocument
  const view = doc?.defaultView
  const Observer = view?.IntersectionObserver ?? globalThis.IntersectionObserver
  if (typeof Observer !== 'function') return

  const documentKey = doc ?? globalThis
  let pools = poolsByDocument.get(documentKey)
  if (!pools) {
    pools = new Set()
    poolsByDocument.set(documentKey, pools)
  }
  const root = options.root ?? null
  const key = optionsKey(options)
  let pool = [...pools].find((candidate) => candidate.root === root && candidate.key === key)
  if (!pool) {
    const targets = new Map<Element, ObservedTarget>()
    const observer = new Observer((entries) => deliver(entries, targets), options)
    pool = { root, key, observer, targets }
    pools.add(pool)
  }

  const { targets, observer } = pool
  const subscription = { callback }
  let observed = targets.get(target)
  if (observed) {
    observed.subscriptions.add(subscription)
  } else {
    const clock = view?.performance ?? globalThis.performance
    observed = { observedAt: clock?.now() ?? 0, subscriptions: new Set([subscription]) }
    targets.set(target, observed)
    observer.observe(target)
  }

  const { subscriptions } = observed
  const owner = pool
  const siblings = pools
  return () => {
    if (!subscriptions.delete(subscription) || subscriptions.size) return
    targets.delete(target)
    if (targets.size) observer.unobserve(target)
    else {
      observer.disconnect()
      siblings.delete(owner)
      if (!siblings.size) poolsByDocument.delete(documentKey)
    }
  }
}
