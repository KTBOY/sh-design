import assert from 'node:assert/strict'
import { performance } from 'node:perf_hooks'
import process from 'node:process'
import { ShWaterfall } from 'sh-design'
import { h, nextTick, ref } from 'vue'
import { byClass, createEnvironment } from './runtime.mjs'

const sampleCount = 5
const appendCount = 1000
const sizes = [10_000, 50_000]

function makeItems(count, offset = 0) {
  return Array.from({ length: count }, (_, i) => ({
    id: offset + i,
    width: 100,
    height: 60 + ((offset + i) % 97)
  }))
}

async function measure(operation) {
  const start = performance.now()
  operation()
  await nextTick()
  return performance.now() - start
}

async function sample(size) {
  const environment = createEnvironment()
  const instance = ref(null)
  const items = ref(makeItems(size))
  const appended = makeItems(appendCount, size)
  const replacement = makeItems(size + appendCount, size + appendCount)

  try {
    let root
    const mount = await measure(() => {
      const mounted = environment.mount(() =>
        h(
          ShWaterfall,
          {
            ref: instance,
            items: items.value,
            cols: 3,
            animate: false,
            finished: true
          },
          {
            item: ({ item }) => h('span', { class: 'fixture-item' }, String(item.id))
          }
        )
      )
      root = mounted.root
    })
    const [body] = byClass(root, 'sh-waterfall__body')
    const initialHeight = Number.parseFloat(body.style.height)
    assert(initialHeight > 0)

    const append = await measure(() => items.value.push(...appended))
    assert(Number.parseFloat(body.style.height) > initialHeight)

    const replace = await measure(() => {
      items.value = replacement
    })
    assert(byClass(root, 'fixture-item').every((node) => Number(node.text) >= replacement[0].id))

    const [viewport] = byClass(root, 'sh-waterfall')
    viewport.clientWidth = 480
    const relayout = await measure(() => instance.value.relayout())
    assert.equal(byClass(root, 'sh-waterfall__item')[0].style.width, '152px')

    const scroll = await measure(() => {
      instance.value.scrollTo(Number.parseFloat(body.style.height) / 2)
      environment.runFrame(100)
    })
    const visible = byClass(root, 'fixture-item')
    assert(visible.length > 0 && visible.length < size)
    assert(visible.every((node) => Number(node.text) >= replacement[0].id + size / 4))

    return { mount, append, replace, relayout, scroll, rendered: visible.length }
  } finally {
    environment.dispose()
  }
}

function median(samples) {
  return [...samples].sort((a, b) => a - b)[Math.floor(samples.length / 2)]
}

console.log(`ShWaterfall with Vue's test renderer (${process.version})`)
console.log(
  `Median of ${sampleCount} runs after one warm-up per size. Each append adds ${appendCount} items.`
)
const rows = []
for (const size of sizes) {
  const samples = []
  await sample(size)
  for (let i = 0; i < sampleCount; i++) samples.push(await sample(size))
  rows.push({
    items: size,
    'mount (ms)': median(samples.map((result) => result.mount)).toFixed(2),
    'append (ms)': median(samples.map((result) => result.append)).toFixed(2),
    'replace (ms)': median(samples.map((result) => result.replace)).toFixed(2),
    'relayout (ms)': median(samples.map((result) => result.relayout)).toFixed(2),
    'scroll (ms)': median(samples.map((result) => result.scroll)).toFixed(2),
    'rendered after scroll': median(samples.map((result) => result.rendered))
  })
}
console.table(rows)
