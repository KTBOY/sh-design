import assert from 'node:assert/strict'
import process from 'node:process'
import { test } from 'node:test'
import { setTimeout as delay } from 'node:timers/promises'
import { pathToFileURL } from 'node:url'
import { ShLazyImage, ShSeamlessScroll, ShSkeleton, ShWaterfall } from 'sh-design'
import { createRenderer, h, nextTick, ref } from 'vue'

function createNode(type, text = '') {
  return Object.assign(new EventTarget(), {
    ownerDocument: window.document,
    type,
    text,
    parent: null,
    children: [],
    props: {},
    style: {},
    clientWidth: 320,
    clientHeight: 240,
    offsetWidth: 640,
    offsetHeight: 480,
    scrollTop: 0,
    scrollTo({ top }) {
      this.scrollTop = top
      this.dispatchEvent(new Event('scroll'))
    }
  })
}

function remove(node) {
  if (!node.parent) return
  const siblings = node.parent.children
  siblings.splice(siblings.indexOf(node), 1)
  node.parent = null
}

const renderer = createRenderer({
  createElement: (type) => createNode(type),
  createText: (text) => createNode('#text', text),
  createComment: (text) => createNode('#comment', text),
  setText: (node, text) => {
    node.text = text
  },
  setElementText(node, text) {
    for (const child of node.children) child.parent = null
    node.children.length = 0
    node.text = text
  },
  patchProp(node, key, _previous, value) {
    node.props[key] = value
    if (key === 'style') Object.assign(node.style, value)
  },
  parentNode: (node) => node.parent,
  nextSibling: (node) => node.parent?.children[node.parent.children.indexOf(node) + 1] ?? null,
  insert(node, parent, anchor = null) {
    remove(node)
    const index = anchor ? parent.children.indexOf(anchor) : parent.children.length
    assert(index >= 0, 'renderer anchor must be a child of the destination')
    parent.children.splice(index, 0, node)
    node.parent = parent
  },
  remove
})

function observerClass(instances) {
  return class {
    constructor(callback, options) {
      this.callback = callback
      this.options = options
      this.targets = new Set()
      instances.push(this)
    }

    observe(target) {
      this.targets.add(target)
    }
    unobserve(target) {
      this.targets.delete(target)
    }
    disconnect() {
      this.targets.clear()
    }

    notify(isIntersecting = true) {
      this.callback(
        [...this.targets].map((target) => ({ target, isIntersecting })),
        this
      )
    }
  }
}

export function createEnvironment() {
  const intersections = []
  const resizes = []
  const frames = new Map()
  const apps = new Set()
  let frameId = 0
  const globals = {
    window: Object.assign(new EventTarget(), { document: {} }),
    IntersectionObserver: observerClass(intersections),
    ResizeObserver: observerClass(resizes),
    requestAnimationFrame(callback) {
      frames.set(++frameId, callback)
      return frameId
    },
    cancelAnimationFrame(id) {
      frames.delete(id)
    }
  }
  const originals = Object.keys(globals).map((key) => [
    key,
    Object.getOwnPropertyDescriptor(globalThis, key)
  ])
  for (const [key, value] of Object.entries(globals)) {
    Object.defineProperty(globalThis, key, { configurable: true, writable: true, value })
  }
  return {
    mount(render) {
      const root = createNode('#root')
      const app = renderer.createApp({ render })
      app.mount(root)
      apps.add(app)
      return {
        root,
        unmount() {
          if (apps.delete(app)) app.unmount()
        }
      }
    },
    intersections,
    resizes,
    frames,
    runFrame(time) {
      for (const id of [...frames.keys()]) {
        const callback = frames.get(id)
        frames.delete(id)
        callback?.(time)
      }
    },
    dispose() {
      try {
        for (const app of apps) app.unmount()
      } finally {
        apps.clear()
        for (const [key, descriptor] of originals) {
          if (descriptor) Object.defineProperty(globalThis, key, descriptor)
          else Reflect.deleteProperty(globalThis, key)
        }
      }
    }
  }
}

export function byClass(node, name) {
  const matches = node.props.class?.split(/\s+/).includes(name) ? [node] : []
  for (const child of node.children) matches.push(...byClass(child, name))
  return matches
}

function useEnvironment(context) {
  const environment = createEnvironment()
  context.after(() => environment.dispose())
  return environment
}

function registerTests() {
  for (const direction of ['down', 'right']) {
    test(`ShSeamlessScroll keeps static ${direction} content in place on reset`, async (context) => {
      const env = useEnvironment(context)
      const instance = ref(null)
      const { root } = env.mount(() => h(ShSeamlessScroll, { direction, ref: instance }))
      const [track] = byClass(root, 'sh-seamless-scroll__track')
      const [content] = byClass(root, 'sh-seamless-scroll__content')
      content.offsetWidth = content.offsetHeight = 80
      env.resizes[0].notify()
      await nextTick()
      assert.equal(byClass(root, 'sh-seamless-scroll__content').length, 1)
      assert.equal(track.style.transform, '')
      instance.value.reset()
      assert.equal(track.style.transform, '')
      assert.equal(env.frames.size, 0)
    })
  }

  test('ShSeamlessScroll counts multiple loops in one frame and keeps the remainder', async (context) => {
    const env = useEnvironment(context)
    const instance = ref(null)
    const loops = []
    const speed = ref(1000)
    const { root } = env.mount(() =>
      h(ShSeamlessScroll, {
        ref: instance,
        force: true,
        speed: speed.value,
        onLoop: (count) => loops.push(count)
      })
    )
    const [track] = byClass(root, 'sh-seamless-scroll__track')
    const [content] = byClass(root, 'sh-seamless-scroll__content')
    content.offsetHeight = 40
    env.resizes[0].notify()
    await nextTick()
    env.runFrame(0)
    env.runFrame(100)
    assert.deepEqual(loops, [2])
    assert.equal(track.style.transform, 'translate3d(0, -20px, 0)')
    env.runFrame(200)
    assert.deepEqual(loops, [2, 5])
    assert.equal(track.style.transform, 'translate3d(0, 0px, 0)')
    instance.value.reset()
    speed.value = 400_000_000
    await nextTick()
    env.runFrame(300)
    assert.deepEqual(loops, [2, 5, 1_000_000])
    assert.equal(track.style.transform, 'translate3d(0, 0px, 0)')
  })

  test('all four step directions stop offscreen and restart with one frame', async (context) => {
    context.mock.timers.enable({ apis: ['setTimeout'] })
    const env = useEnvironment(context)
    for (const [direction, expected] of Object.entries({
      left: '-10px, 0',
      right: '-630px, 0',
      up: '0, -10px',
      down: '0, -470px'
    })) {
      const { root, unmount } = env.mount(() =>
        h(ShSeamlessScroll, {
          speed: 200,
          direction,
          singleStep: 10,
          singleWait: 100
        })
      )
      await nextTick()
      const io = env.intersections.at(-1)
      env.runFrame(100)
      env.runFrame(170)
      assert.equal(
        byClass(root, 'sh-seamless-scroll__track')[0].style.transform,
        'translate3d(' + expected + ', 0)'
      )
      assert.equal(env.frames.size, 0)
      io.notify(false)
      context.mock.timers.tick(100)
      assert.equal(env.frames.size, 0)
      io.notify()
      io.notify()
      assert.equal(env.frames.size, 1)
      const [target] = io.targets
      io.callback([
        { target, isIntersecting: true },
        { target, isIntersecting: false }
      ])
      assert.equal(env.frames.size, 0)
      unmount()
      assert.equal(env.frames.size, 0)
    }
  })

  test('pending skeleton delay is cancelled on fast completion and unmount', async (context) => {
    context.mock.timers.enable({ apis: ['setTimeout'] })
    const env = useEnvironment(context)
    const loading = ref(false)
    const { root, unmount } = env.mount(() =>
      h(ShSkeleton, { loading: loading.value, throttle: 50 })
    )
    for (const state of [true, false]) {
      loading.value = state
      await nextTick()
    }
    context.mock.timers.tick(60)
    await nextTick()
    assert.equal(byClass(root, 'sh-skeleton__group').length, 0)
    loading.value = true
    await nextTick()
    unmount()
    context.mock.timers.tick(60)
    await nextTick()
    assert.equal(root.children.length, 0)
  })
  test('image observers share a configuration, isolate targets and drop stale notifications', async (context) => {
    const env = useEnvironment(context)
    const calls = []
    const image = (id, rootMargin = '20px') =>
      env.mount(() =>
        h(ShLazyImage, {
          lazy: 'observer',
          rootMargin,
          loader: async () => {
            calls.push(id)
            return '/photo.jpg'
          }
        })
      )
    const first = image(1)
    const second = image(2)
    const third = image(3, '50px')
    assert.equal(env.intersections.length, 2)
    const [pool, other] = env.intersections
    assert.equal(pool.targets.size, 2)
    const [a, b] = pool.targets
    first.unmount()
    pool.callback([{ target: a, isIntersecting: true }], pool)
    assert.deepEqual(calls, [])
    assert.equal(pool.targets.size, 1)
    pool.callback([{ target: b, isIntersecting: true }], pool)
    assert.deepEqual(calls, [2])
    assert.equal(pool.targets.size, 0)
    assert.equal(other.targets.size, 1)
    second.unmount()
    third.unmount()
    assert.equal(other.targets.size, 0)
    const replacement = image(4)
    assert.equal(env.intersections.length, 3)
    replacement.unmount()
    await nextTick()
  })

  test('missing observers still allow images, layout and load-more without leaking frames', async (context) => {
    const env = useEnvironment(context)
    globalThis.IntersectionObserver = undefined
    globalThis.ResizeObserver = undefined
    const ticker = env.mount(() => h(ShSeamlessScroll, { active: false }))
    const host = byClass(ticker.root, 'sh-seamless-scroll')[0]
    host.clientHeight = 800
    window.dispatchEvent(new Event('resize'))
    await nextTick()
    assert.equal(byClass(ticker.root, 'sh-seamless-scroll__content').length, 1)
    ticker.unmount()
    const image = env.mount(() => h(ShLazyImage, { lazy: 'observer', src: '/eager.png' }))
    let loads = 0
    const feed = env.mount(() => h(ShWaterfall, { items: [], onLoadMore: () => loads++ }))
    await nextTick()
    assert.equal(byClass(image.root, 'sh-lazy-image__inner')[0].props.src, '/eager.png')
    assert.equal(loads, 1)
    byClass(feed.root, 'sh-waterfall')[0].dispatchEvent(new Event('scroll'))
    feed.unmount()
    assert.equal(env.frames.size, 0)
    window.dispatchEvent(new Event('resize'))
    assert.equal(env.frames.size, 0)
  })
  test('ShLazyImage waits for intersection and emits the decoded URL', async (context) => {
    const environment = useEnvironment(context)
    const loads = []
    const { root } = environment.mount(() =>
      h(
        ShLazyImage,
        {
          src: '/photo.jpg',
          lazy: 'observer',
          onLoad: (payload) => loads.push(payload)
        },
        { placeholder: () => h('span', { class: 'fixture-placeholder' }, 'Loading') }
      )
    )

    const [observer] = environment.intersections
    observer.notify(false)
    await nextTick()
    assert.equal(byClass(root, 'fixture-placeholder').length, 1)
    assert.equal(byClass(root, 'sh-lazy-image__inner').length, 0)

    observer.notify()
    await nextTick()
    const [image] = byClass(root, 'sh-lazy-image__inner')
    assert.equal(image.props.src, '/photo.jpg')
    assert.equal(observer.targets.size, 0)
    image.props.onLoad()
    await nextTick()
    assert.deepEqual(loads, [{ url: '/photo.jpg' }])
    assert.equal(byClass(root, 'is-loaded').length, 1)
    assert.equal(byClass(root, 'fixture-placeholder').length, 0)
  })

  test('ShSeamlessScroll copies the slot, pauses, resumes and cancels its frame', async (context) => {
    const environment = useEnvironment(context)
    const loops = []
    const instance = ref(null)
    const { root, unmount } = environment.mount(() =>
      h(
        ShSeamlessScroll,
        {
          ref: instance,
          speed: 4800,
          onLoop: (count) => loops.push(count)
        },
        { default: () => h('span', { class: 'fixture-content' }, 'Announcement') }
      )
    )

    await delay(0)
    assert.equal(byClass(root, 'fixture-content').length, 2)
    const [original, copy] = byClass(root, 'sh-seamless-scroll__content')
    assert.equal(original.props['aria-hidden'], undefined)
    assert.equal(copy.props['aria-hidden'], 'true')
    assert.equal(environment.frames.size, 1)
    environment.runFrame(100)
    environment.runFrame(150)
    const [track] = byClass(root, 'sh-seamless-scroll__track')
    assert.equal(track.style.transform, 'translate3d(0, -240px, 0)')
    environment.runFrame(200)
    assert.deepEqual(loops, [1])
    instance.value.reset()
    assert.equal(track.style.transform, 'translate3d(0, 0px, 0)')

    const [scroller] = byClass(root, 'sh-seamless-scroll')
    scroller.props.onMouseenter()
    assert.equal(environment.frames.size, 0)
    scroller.props.onMouseleave()
    assert.equal(environment.frames.size, 1)
    unmount()
    assert.equal(environment.frames.size, 0)
    assert.equal(environment.intersections[0].targets.size, 0)
    assert.equal(environment.resizes[0].targets.size, 0)
  })

  test('ShSeamlessScroll stops its queued frame and remeasures the new direction', async (context) => {
    const environment = useEnvironment(context)
    const speed = ref(120)
    const direction = ref('up')
    const wheel = ref(false)
    const { root, unmount } = environment.mount(() =>
      h(ShSeamlessScroll, {
        speed: speed.value,
        direction: direction.value,
        wheel: wheel.value
      })
    )
    await delay(0)
    await nextTick()
    assert.equal(environment.frames.size, 1)
    const [cancelled] = environment.frames.values()
    speed.value = 0
    await nextTick()
    assert.equal(environment.frames.size, 0)
    const [scroller] = byClass(root, 'sh-seamless-scroll')
    const [track] = byClass(root, 'sh-seamless-scroll__track')
    direction.value = 'right'
    await nextTick()
    assert.equal(track.style.transform, 'translate3d(-640px, 0, 0)')
    speed.value = 120
    await nextTick()
    cancelled(0)
    assert.equal(environment.frames.size, 1)
    assert.equal(track.style.transform, 'translate3d(-640px, 0, 0)')

    scroller.props.onMouseenter()
    assert.equal(environment.frames.size, 0)
    const dispatchWheel = () =>
      scroller.dispatchEvent(
        Object.assign(new Event('wheel', { cancelable: true }), { deltaY: 32 })
      )
    assert.equal(dispatchWheel(), true)
    wheel.value = true
    await nextTick()
    assert.equal(dispatchWheel(), false)
    assert.equal(track.style.transform, 'translate3d(-32px, 0, 0)')
    wheel.value = false
    await nextTick()
    assert.equal(dispatchWheel(), true)
    assert.equal(track.style.transform, 'translate3d(-32px, 0, 0)')
    unmount()
    assert.equal(environment.frames.size, 0)
  })

  test('ShSkeleton replaces generated placeholders with the default slot', async (context) => {
    const environment = useEnvironment(context)
    const loading = ref(true)
    const { root } = environment.mount(() =>
      h(
        ShSkeleton,
        {
          loading: loading.value,
          count: 2,
          rows: 2
        },
        { default: () => h('p', { class: 'fixture-result' }, 'Loaded') }
      )
    )

    assert.equal(byClass(root, 'sh-skeleton__group').length, 2)
    assert.deepEqual(
      byClass(root, 'sh-skeleton__row').map(({ style }) => style.width),
      ['100%', '60%', '100%', '60%']
    )
    assert.equal(byClass(root, 'fixture-result').length, 0)
    loading.value = false
    await nextTick()
    assert.equal(byClass(root, 'sh-skeleton__group').length, 0)
    assert.equal(byClass(root, 'fixture-result')[0].text, 'Loaded')
  })

  test('ShWaterfall renders item and footer slots and emits click, scroll and gated load-more', async (context) => {
    const environment = useEnvironment(context)
    const items = Array.from({ length: 12 }, (_, id) => ({ id }))
    const instance = ref(null)
    const clicks = []
    const scrolls = []
    let loadCount = 0
    const { root, unmount } = environment.mount(() =>
      h(
        ShWaterfall,
        {
          ref: instance,
          items,
          cols: 2,
          gap: 0,
          ratios: [1],
          buffer: 0,
          animate: false,
          onItemClick: (payload) => clicks.push(payload),
          onScroll: (payload) => scrolls.push(payload),
          onLoadMore: () => {
            loadCount++
          }
        },
        {
          item: ({ item, index, width, height }) =>
            h('span', { class: 'fixture-item' }, `${item.id}/${index}/${width}/${height}`),
          footer: ({ loading, finished }) =>
            h('span', { class: 'fixture-footer' }, `${loading}/${finished}`)
        }
      )
    )
    await nextTick()

    const [body] = byClass(root, 'sh-waterfall__body')
    assert.equal(body.style.height, '960px')
    assert.equal(byClass(root, 'sh-waterfall__item').length, 4)
    assert.equal(byClass(root, 'fixture-item')[0].text, '0/0/160/160')
    assert.equal(byClass(root, 'fixture-footer')[0].text, 'false/false')
    byClass(root, 'sh-waterfall__item')[0].props.onClick()
    assert.deepEqual(clicks, [{ item: items[0], index: 0 }])

    instance.value.scrollTo(720)
    environment.runFrame(100)
    await nextTick()
    assert.deepEqual(scrolls, [{ scrollTop: 720 }])
    assert.equal(byClass(root, 'fixture-item')[0].text, '8/8/160/160')
    const [observer] = environment.intersections
    observer.notify()
    observer.notify()
    assert.equal(loadCount, 1)
    unmount()
    assert.equal(observer.targets.size, 0)
    assert.equal(environment.resizes[0].targets.size, 0)
  })
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) registerTests()
