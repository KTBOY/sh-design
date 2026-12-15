import assert from 'node:assert/strict'
import { test } from 'node:test'
import { setTimeout as delay } from 'node:timers/promises'
import { ShWaterfall } from 'sh-design'
import { h, nextTick, reactive, ref, shallowRef } from 'vue'
import { byClass, createEnvironment } from './runtime.mjs'

function mountWaterfall(context, options = {}, onRender = () => {}) {
  const environment = createEnvironment()
  context.after(() => environment.dispose())
  const state = reactive({ items: [], cols: 2, gap: 0, animate: false, ...options })
  const instance = shallowRef(null)
  const loads = []
  const { root } = environment.mount(() =>
    h(
      ShWaterfall,
      { ...state, ref: instance, onLoadMore: () => loads.push(state.items.length) },
      {
        item: ({ item }) => {
          onRender()
          return h('span', { class: 'fixture-item' }, String(item.id))
        }
      }
    )
  )
  const geometry = () =>
    byClass(root, 'sh-waterfall__item').map(({ style }) => [
      style.width,
      style.height,
      style.transform
    ])
  return {
    environment,
    state,
    instance,
    loads,
    geometry,
    viewport: byClass(root, 'sh-waterfall')[0]
  }
}

test('Waterfall coalesces same-turn append and column changes', async (context) => {
  const { state, geometry } = mountWaterfall(context, {
    layout: 'grid',
    virtual: false,
    items: [{ id: 1 }, { id: 2 }],
    finished: true
  })
  await nextTick()
  state.cols = 3
  state.items.push({ id: 3 })
  await nextTick()
  assert.deepEqual(geometry(), [
    ['106px', '106px', 'translate3d(0px, 0px, 0)'],
    ['106px', '106px', 'translate3d(106px, 0px, 0)'],
    ['106px', '106px', 'translate3d(212px, 0px, 0)']
  ])
  state.cols = 1
  state.items.push({ id: 4 })
  await nextTick()
  assert.deepEqual(
    geometry(),
    [0, 320, 640, 960].map((top) => ['320px', '320px', `translate3d(0px, ${top}px, 0)`])
  )
})

test('Waterfall recalculates visible item dimensions and dimension keys', async (context) => {
  const { state, geometry } = mountWaterfall(context, {
    cols: 1,
    finished: true,
    items: [{ id: 1, width: 320, height: 100, w: 320, h: 80 }]
  })
  await nextTick()
  assert.equal(geometry()[0][1], '100px')
  state.items[0].height = 180
  await nextTick()
  assert.equal(geometry()[0][1], '180px')
  state.widthKey = 'w'
  state.heightKey = 'h'
  await nextTick()
  assert.equal(geometry()[0][1], '80px')
})

test('Waterfall tracks ref-backed dimensions inside reactive items', async (context) => {
  const height = ref(100)
  const { geometry } = mountWaterfall(context, {
    cols: 1,
    items: [{ id: 1, width: 320, height }],
    finished: true
  })
  await nextTick()
  assert.equal(geometry()[0][1], '100px')
  height.value = 180
  await nextTick()
  assert.equal(geometry()[0][1], '180px')
})

test('Waterfall reuses the rendered range until scrolling crosses a card boundary', async (context) => {
  let renders = 0
  const { environment, geometry, instance } = mountWaterfall(
    context,
    {
      cols: 1,
      layout: 'grid',
      buffer: 0,
      finished: true,
      items: Array.from({ length: 10_000 }, (_, id) => ({ id }))
    },
    () => renders++
  )
  await nextTick()
  assert.deepEqual(geometry(), [['320px', '320px', 'translate3d(0px, 0px, 0)']])
  const initialRenders = renders
  for (const top of [1, 2, 3]) {
    instance.value.scrollTo(top)
    environment.runFrame(top)
    await nextTick()
  }
  assert.equal(renders, initialRenders)
  instance.value.scrollTo(100)
  environment.runFrame(100)
  await nextTick()
  assert.deepEqual(geometry(), [
    ['320px', '320px', 'translate3d(0px, 0px, 0)'],
    ['320px', '320px', 'translate3d(0px, 320px, 0)']
  ])
  assert.equal(renders - initialRenders, 2)
})

test('Waterfall suppresses empty pagination loops and permits explicit retry and progress', async (context) => {
  const { environment, loads, state, instance } = mountWaterfall(context)
  await nextTick()
  assert.deepEqual(loads, [0])
  const [observer] = environment.intersections
  for (let i = 0; i < 3; i++) {
    state.loading = true
    await nextTick()
    state.items = []
    state.loading = false
    await nextTick()
    observer.notify()
  }
  assert.deepEqual(loads, [0])
  instance.value.check()
  instance.value.check()
  assert.deepEqual(loads, [0, 0])

  state.loading = true
  await nextTick()
  state.items.push({ id: 1 })
  state.loading = false
  await nextTick()
  await nextTick()
  assert.deepEqual(loads, [0, 0, 1])
  state.loading = true
  await nextTick()
  state.items = [...state.items]
  state.loading = false
  await nextTick()
  await nextTick()
  assert.deepEqual(loads, [0, 0, 1])
  state.finished = true
  await nextTick()
  observer.notify()
  assert.deepEqual(loads, [0, 0, 1])
  state.finished = false
  await nextTick()
  await nextTick()
  assert.deepEqual(loads, [0, 0, 1, 1])
})

test('Waterfall checks an expanded viewport and recovers after a zero-width resize', async (context) => {
  const { environment, viewport, loads, geometry } = mountWaterfall(context, {
    cols: 1,
    layout: 'grid',
    buffer: 0,
    threshold: 1,
    items: [{ id: 1 }, { id: 2 }, { id: 3 }]
  })
  await nextTick()
  assert.equal(geometry().length, 1)
  const [resize] = environment.resizes
  viewport.clientWidth = 0
  viewport.clientHeight = 0
  resize.notify()
  environment.intersections[0].notify()
  assert.deepEqual(loads, [])
  viewport.clientWidth = 400
  viewport.clientHeight = 700
  resize.notify()
  await delay(140)
  await nextTick()
  assert.equal(geometry()[0][0], '400px')
  assert.deepEqual(loads, [])
  viewport.clientHeight = 1300
  resize.notify()
  await nextTick()
  assert.equal(geometry().length, 3)
  assert.deepEqual(loads, [3])
})
