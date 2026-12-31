import assert from 'node:assert/strict'
import { readFile, readdir, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'
import { renderToString } from 'vue/server-renderer'
import { fixture } from './ssr-fixture.mjs'
import { verifyConfig } from './config-browser.mjs'
import { verifyKeyboard } from './keyboard-browser.mjs'
import { verifyStandaloneViewer } from './viewer-browser.mjs'

const require = createRequire(import.meta.url)
const playwrightPath =
  process.env.SH_DESIGN_PLAYWRIGHT_PATH ??
  join(tmpdir(), 'sh-design-browser', 'node_modules', 'playwright-core')
const { chromium } = require(resolve(playwrightPath))
const baseline = new URL('./browser-baseline.json', import.meta.url)
const origin = 'http://sh-design.test'
const update = process.argv.slice(2).includes('--update')

const html = `<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<link rel="stylesheet" href="/style.css">
<style>
  body { margin: 0; }
  #app { padding: 16px; }
  main { display: grid; grid-template-columns: minmax(0, 1fr); gap: 16px; }
  @media (min-width: 640px) {
    main { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  }
  .images { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; }
  .row { height: 32px; }
  .tile { width: 100%; height: 100%; background: #e1e9fa; }
</style>
<script type="importmap">
  {"imports":{"vue":"/vue.js","sh-design":"/sh-design.js"}}
</script>
<div id="app"></div>
<script type="module">
  import { createApp, h, KeepAlive, ref } from 'vue'
  import { ShLazyImage, ShSkeleton, ShSeamlessScroll, ShWaterfall } from 'sh-design'

  const image = '/image.svg'
  const imageProps = { height: 100, radius: 8, lazy: false }
  const items = Array.from({ length: 42 }, (_, id) => ({
    id, width: 4, height: 3 + id % 3
  }))
  const events = { scrolls: [], clicks: [], pages: 0 }
  window.fixtureEvents = events
  const active=ref(true)
  window.hidePreviewHost=()=>{active.value=false}

  createApp({
    render: () => h('main', [
      h('section', { class: 'images' }, [
        h(KeepAlive, null, { default:()=>active.value ? h(ShLazyImage, { ...imageProps, id: 'loaded', src: image, alt: 'Blue tile', preview: true, previewSrcList:[image, image+'?2'] }) : h('div') }),
        h(ShLazyImage, { ...imageProps, id: 'loading', loader: () => new Promise(() => {}) }),
        h(ShLazyImage, { ...imageProps, id: 'failed', src: '/broken.svg', errorText: 'Image unavailable' })
      ]),
      h(ShSkeleton, { loading: true, avatar: true, title: true, rows: 3, round: true }),
      h(ShSeamlessScroll, { active: false, wheel: true, style: { height: '88px' } }, () =>
        Array.from({ length: 5 }, (_, index) => h('div', { class: 'row' }, 'Row ' + (index + 1)))
      ),
      h(ShWaterfall, {
        items, animate: false, buffer: 32, threshold: 0, style: { height: '220px' },
        onScroll: ({ scrollTop }) => events.scrolls.push(scrollTop),
        onItemClick: ({ index }) => events.clicks.push(index),
        onLoadMore: () => events.pages++
      }, { item: ({ index }) => h('div', { class: 'tile', 'data-index': index }, 'Tile ' + index) })
    ])
  }).mount('#app')
</script>
`

const resources = new Map([
  [
    '/ssr-fixture.mjs',
    ['text/javascript', await readFile(new URL('./ssr-fixture.mjs', import.meta.url), 'utf8')]
  ],
  ['/', ['text/html', html]],
  [
    '/vue.js',
    [
      'text/javascript',
      await readFile(require.resolve('vue/dist/vue.runtime.esm-browser.prod.js'), 'utf8')
    ]
  ],
  [
    '/sh-design.js',
    ['text/javascript', await readFile(new URL('../dist/sh-design.js', import.meta.url), 'utf8')]
  ],
  [
    '/style.css',
    ['text/css', await readFile(new URL('../dist/style.css', import.meta.url), 'utf8')]
  ],
  [
    '/image.svg',
    [
      'image/svg+xml',
      '<svg xmlns="http://www.w3.org/2000/svg" width="80" height="60"><rect width="80" height="60" fill="#2869ad"/></svg>'
    ]
  ],
  ['/broken.svg', ['image/svg+xml', 'invalid image']]
])

// Resolve relative ESM chunks without exposing any filesystem paths to the browser.
const dist = new URL('../dist/', import.meta.url)
for (const file of await readdir(dist, { recursive: true })) {
  if (!file.endsWith('.js')) continue
  const key = file.replaceAll('\\', '/')
  resources.set('/' + key, ['text/javascript', await readFile(new URL(key, dist), 'utf8')])
}
const css = {}
for (const slug of [
  'config-provider',
  'image-viewer',
  'lazy-image',
  'seamless-scroll',
  'skeleton',
  'waterfall'
]) {
  css[slug] = await readFile(require.resolve('sh-design/' + slug + '/style.css'), 'utf8')
}

async function measure(page) {
  return page.evaluate(() => {
    function sample(selector, properties) {
      const element = document.querySelector(selector)
      const { x, y, width, height } = element.getBoundingClientRect()
      const style = getComputedStyle(element)
      return {
        rect: [x, y, width, height].map((value) => Math.round(value * 100) / 100),
        styles: Object.fromEntries(properties.map((property) => [property, style[property]]))
      }
    }

    return {
      pageWidth: document.documentElement.scrollWidth,
      loadedImage: sample('#loaded', ['borderRadius', 'overflow']),
      imageContent: sample('#loaded .sh-lazy-image__inner', ['objectFit', 'opacity']),
      loadingImage: sample('#loading .sh-lazy-image__skeleton', ['backgroundImage']),
      failedImage: sample('#failed .sh-lazy-image__error', ['backgroundColor']),
      errorText: sample('#failed .sh-lazy-image__error-text', ['fontSize', 'color']),
      skeleton: sample('.sh-skeleton__group', ['display', 'alignItems']),
      skeletonAvatar: sample('.sh-skeleton__avatar', ['borderRadius', 'animationName']),
      skeletonFirstRow: sample('.sh-skeleton__row', ['borderRadius', 'backgroundImage']),
      skeletonLastRow: sample('.sh-skeleton__row:last-child', ['borderRadius']),
      seamlessScroll: sample('.sh-seamless-scroll', ['overflow']),
      seamlessTrack: sample('.sh-seamless-scroll__track', ['transform']),
      waterfall: sample('.sh-waterfall', ['overflowX', 'overflowY', 'scrollbarGutter']),
      waterfallFirstTile: sample('.sh-waterfall__item:has([data-index="0"])', [
        'position',
        'transform'
      ]),
      waterfallSecondTile: sample('.sh-waterfall__item:has([data-index="1"])', [
        'position',
        'transform'
      ])
    }
  })
}

// No other stylesheet may supply missing rules or variables in the isolated frame.
async function verifyIndividualStyles(page) {
  const results = await page.evaluate(
    (styles) => {
      const cases = {
        'lazy-image': ['#loading', '#failed'],
        'seamless-scroll': ['.sh-seamless-scroll'],
        skeleton: ['.sh-skeleton'],
        waterfall: ['.sh-waterfall', '#loading']
      }
      const results = []
      for (const [name, selectors] of Object.entries(cases)) {
        const frame = document.createElement('iframe')
        frame.style.cssText = 'position:fixed;left:-2000px;width:600px;height:700px'
        document.body.append(frame)
        const doc = frame.contentDocument
        const stylesheet = doc.createElement('style')
        doc.head.append(stylesheet)
        for (const selector of selectors)
          doc.body.append(document.querySelector(selector).cloneNode(true))
        const snapshot = (rules) => {
          stylesheet.textContent = rules
          return [...doc.body.querySelectorAll('*')].map((element) => {
            const s = doc.defaultView.getComputedStyle(element)
            return [
              s.display,
              s.position,
              s.width,
              s.height,
              s.overflow,
              s.borderRadius,
              s.color,
              s.background,
              s.objectFit,
              s.animationName
            ]
          })
        }
        results.push([name, snapshot(styles.full), snapshot(styles[name])])
        frame.remove()
      }
      return results
    },
    { ...css, full: resources.get('/style.css')[1] }
  )
  for (const [name, full, standalone] of results) assert.deepEqual(standalone, full, name)
}

async function verifyInteractions(page) {
  const fallback = await page.evaluate(async () => {
    const { vSkeleton } = await import('sh-design')
    const target = document.createElement('section')
    document.body.append(target)
    const saved = window.ResizeObserver
    try {
      window.ResizeObserver = undefined
      vSkeleton.mounted(target, { value: true, modifiers: { deep: true } })
      const mask = target.classList.contains('sh-skeleton-mask')
      vSkeleton.beforeUnmount(target)
      return mask && !target.className && !target.style.position
    } finally {
      window.ResizeObserver = saved
      target.remove()
    }
  })
  assert.ok(fallback, 'Deep skeleton falls back to a removable mask without ResizeObserver')
  const restored = await page.evaluate(async () => {
    const { vSkeleton } = await import('sh-design')
    const host = document.createElement('div')
    const text = document.createElement('span')
    text.textContent = 'test'
    host.append(text)
    document.body.append(host)
    const paint = () =>
      new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
    vSkeleton.mounted(host, { value: true, modifiers: { deep: true } })
    await paint()
    const block = () => host.querySelector('.sh-skeleton-deep__block')
    const before = block().offsetWidth
    text.textContent = 'test with more content'
    host.style.setProperty('--sh-skeleton-bg', 'red')
    await paint()
    const changed =
      block().offsetWidth > before &&
      getComputedStyle(block()).getPropertyValue('--sh-skeleton-bg').trim() === 'red'
    vSkeleton.beforeUnmount(host)
    const ok =
      changed &&
      host.firstChild === text &&
      !host.style.position &&
      !host.hasAttribute('aria-busy') &&
      !host.querySelector('[data-sh-skeleton-hidden]') &&
      !block()
    host.remove()
    return ok
  })
  assert.ok(restored, 'Deep skeleton updates text and theme and restores its host')
  const image = page.locator('#loaded')
  await image.hover()
  await image.locator('.sh-lazy-image__preview-mask').click()
  const viewer = page.locator('.sh-image-viewer')
  await viewer.waitFor()
  await viewer.locator('[aria-label="放大"]').click()
  assert.match(await viewer.locator('img').getAttribute('style'), /scale\(1\.2\)/)
  await page.keyboard.press('ArrowRight')
  await page.waitForFunction(() =>
    document.querySelector('.sh-image-viewer__img').src.endsWith('?2')
  )
  await page.keyboard.press('Escape')
  await viewer.waitFor({ state: 'hidden' })
  await page.waitForFunction(() => document.body.style.overflow !== 'hidden')

  await page.locator('.sh-seamless-scroll').hover()
  await page.mouse.wheel(0, 32)
  await page.waitForFunction(() => {
    const track = document.querySelector('.sh-seamless-scroll__track')
    return new DOMMatrixReadOnly(getComputedStyle(track).transform).m42 === -32
  })

  const firstTile = page.locator('[data-index="0"]')
  const waterfall = page.locator('.sh-waterfall')
  assert.ok((await waterfall.locator('.tile').count()) < 42)
  await firstTile.click()
  await waterfall.hover()
  await page.mouse.wheel(0, 320)
  await page.waitForFunction(() => window.fixtureEvents.scrolls.some((top) => top > 0))
  await firstTile.waitFor({ state: 'detached' })

  await waterfall.evaluate((element) => {
    element.scrollTop = element.scrollHeight
  })
  await page.locator('[data-index="41"]').waitFor({ state: 'attached' })
  await page.waitForFunction(() => window.fixtureEvents.pages > 0)
  assert.deepEqual(await page.evaluate(() => window.fixtureEvents.clicks), [0])
  await image.hover()
  await image.locator('.sh-lazy-image__preview-mask').click()
  await viewer.waitFor()
  await page.evaluate(() => window.hidePreviewHost())
  await viewer.waitFor({ state: 'detached', timeout: 3000 })
  assert.equal(await page.evaluate(() => document.body.style.overflow), '')

  const [virtual, full] = await page.evaluate(async () => {
    const { createApp, h, nextTick } = await import('vue')
    const { ShWaterfall } = await import('sh-design')
    const items = Array.from({ length: 24 }, (_, id) => ({ id, width: 100, height: 90 + id }))
    const samples = []
    for (const virtual of [true, false]) {
      const host = document.createElement('div')
      document.body.append(host)
      const app = createApp(() =>
        h(
          ShWaterfall,
          {
            items,
            virtual,
            finished: true,
            buffer: 0,
            style: { width: '300px', height: '250px' }
          },
          { item: ({ index, width, height }) => h('span', index + '/' + width + '/' + height) }
        )
      )
      app.mount(host)
      await nextTick()
      samples.push(
        [...host.querySelectorAll('.sh-waterfall__item')]
          .filter((el) => new DOMMatrixReadOnly(getComputedStyle(el).transform).m42 < 250)
          .map((el) => [
            el.textContent,
            el.style.transform,
            el.firstChild.className,
            el.firstChild.style.animationDelay
          ])
      )
      app.unmount()
      host.remove()
    }
    return samples
  })
  assert.ok(virtual.length > 1)
  assert.deepEqual(virtual, full)
}

async function verifyCachedFeed(page) {
  const result = await page.evaluate(async () => {
    const { createApp, h, KeepAlive, nextTick, ref } = await import('vue')
    const { ShWaterfall } = await import('sh-design')
    const host = document.createElement('div')
    host.style.cssText = 'position:fixed;top:0;left:0;width:250px'
    document.body.append(host)
    const show = ref(true)
    const items = ref([{ id: 1 }])
    const loads = []
    const app = createApp(() =>
      h(KeepAlive, null, {
        default: () =>
          show.value
            ? h(
                ShWaterfall,
                {
                  items: items.value,
                  style: { height: '200px' },
                  onLoadMore: () => loads.push(items.value.length)
                },
                { item: ({ item }) => h('span', item.id) }
              )
            : h('div')
      })
    )
    const paint = async () => {
      await nextTick()
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
    }
    app.mount(host)
    await paint()
    items.value[0] = { id: 2 }
    await paint()
    const card = host.querySelector('.sh-waterfall__card')
    const entered = card.textContent === '2' && card.classList.contains('sh-waterfall__card--in')
    show.value = false
    await paint()
    items.value.push({ id: 3 })
    await paint()
    const inactive = [...loads]
    show.value = true
    await paint()
    app.unmount()
    await paint()
    host.remove()
    return { entered, inactive, loads }
  })
  assert.deepEqual(result, { entered: true, inactive: [1], loads: [1, 2] })
}

async function verifyHydration(page) {
  const html = await renderToString(fixture([]))
  const result = await page.evaluate(async (markup) => {
    const { fixture } = await import('/ssr-fixture.mjs')
    const host = document.createElement('div')
    host.style.cssText = 'position:fixed;top:0;left:0;width:260px'
    document.body.appendChild(host)
    host.innerHTML = markup
    const images = [...host.querySelectorAll('img')]
    const card = host.querySelector('.sh-waterfall__item')
    await Promise.allSettled(images.map((image) => image.decode()))
    // decode() can reject before a native lazy image has completed its
    // request. Exercise the pre-hydration cache path only once both settle.
    const start = performance.now()
    while (images.some((image) => !image.complete)) {
      if (performance.now() - start > 3000) throw new Error('SSR images did not settle')
      await new Promise((resolve) => requestAnimationFrame(resolve))
    }
    const events = []
    const app = fixture(events)
    app.mount(host)
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
    while (events.length < 2 && performance.now() - start < 3000) {
      await new Promise((resolve) => requestAnimationFrame(resolve))
    }
    host.querySelector('.sh-waterfall__item').click()
    const state = {
      events,
      reusedImage: host.querySelector('img') === images[0],
      reusedCard: host.contains(card),
      measured: card.offsetWidth > 0 && !!card.style.transform,
      loaded: host.querySelectorAll('.is-loaded').length,
      failed: host.querySelectorAll('.is-error').length
    }
    app.unmount()
    host.remove()
    return state
  }, html)
  assert.deepEqual(result.events.sort(), ['/image.svg', 'error', 17].sort())
  assert.ok(result.reusedImage && result.reusedCard && result.measured)
  assert.equal(result.loaded, 1)
  assert.equal(result.failed, 1)
}

async function verifyMotion(page) {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.mouse.move(330, 740)
  const animated = await page.evaluate(async () => {
    const { createApp, h, nextTick } = await import('vue')
    const { ShWaterfall, ShSeamlessScroll } = await import('sh-design')
    const host = document.createElement('div')
    host.style.cssText = 'position:fixed;top:0;left:0;width:240px;z-index:100'
    document.body.append(host)
    createApp(() => [
      h(ShSeamlessScroll, { id: 'ticker', style: { height: '60px' } }, () =>
        h('div', { style: { height: '180px' } }, 'scroll')
      ),
      h(
        ShWaterfall,
        { items: ['test'], finished: true, style: { height: '180px' } },
        { item: () => h('span', 'tile') }
      )
    ]).mount(host)
    await nextTick()
    const card = host.querySelector('.sh-waterfall__card')
    const [animation] = card.getAnimations()
    if (!animation) return false
    await animation.finished
    return getComputedStyle(card).opacity === '1'
  })
  assert.ok(animated)
  const read = () => document.querySelector('#ticker .sh-seamless-scroll__track').style.transform
  await page.locator('#ticker').hover()
  const paused = await page.evaluate(read)
  await page.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
  )
  assert.equal(await page.evaluate(read), paused)
  await page.mouse.move(330, 740)
  await page.waitForFunction(
    (value) =>
      document.querySelector('#ticker .sh-seamless-scroll__track').style.transform !== value,
    paused,
    { timeout: 3000 }
  )
}

const browser = await chromium.launch({ channel: 'msedge', headless: true })
try {
  const actual = {}
  for (const width of [360, 1280]) {
    for (const isolated of [false, true]) {
      console.log(width, isolated ? 'component styles' : 'full stylesheet')
      const page = await browser.newPage({
        viewport: { width, height: 800 },
        hasTouch: width === 360 && !isolated,
        reducedMotion: 'reduce'
      })
      const errors = []
      page.on('pageerror', (error) => errors.push(error.message))
      page.on('console', (msg) => {
        if (/hydration.*mismatch/i.test(msg.text())) errors.push(msg.text())
      })
      await page.route('**/*', async (route) => {
        const url = new URL(route.request().url())
        const resource = url.origin === origin && resources.get(url.pathname)
        if (!resource) {
          await route.abort()
          return
        }
        const [contentType, body] = resource
        const styles = isolated && url.pathname === '/style.css'
        await route.fulfill({ contentType, body: styles ? Object.values(css).join('\n') : body })
      })
      await page.goto(origin)
      await page.locator('#loaded.is-loaded').waitFor()
      await page.locator('#failed.is-error').waitFor()
      await page.locator('#loading.is-loading .sh-lazy-image__skeleton').waitFor()
      await page.locator('[data-index="1"]').waitFor()
      await page.waitForFunction(() => {
        const image = document.querySelector('#loaded .sh-lazy-image__inner')
        return image && getComputedStyle(image).opacity === '1'
      })
      const key = `${width}x800`
      if (isolated)
        assert.deepEqual(
          await measure(page),
          actual[key],
          'Component CSS must match the full stylesheet'
        )
      else actual[key] = await measure(page)
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width)
      if (!isolated) await verifyIndividualStyles(page)
      await verifyInteractions(page)
      await verifyConfig(page)
      await verifyStandaloneViewer(page)
      if (!isolated) {
        await verifyHydration(page)
        await verifyCachedFeed(page)
        await verifyKeyboard(page, width === 360)
      }
      await verifyMotion(page)
      assert.deepEqual(errors, [])
      await page.close()
    }
  }
  if (update) {
    const prettier = await import('prettier')
    const filepath = fileURLToPath(baseline)
    const config = await prettier.resolveConfig(filepath)
    await writeFile(
      baseline,
      await prettier.format(JSON.stringify(actual), { ...config, filepath })
    )
    console.log('Updated browser-baseline.json')
  } else {
    const expected = JSON.parse(await readFile(baseline, 'utf8'))
    assert.deepEqual(actual, expected)
  }
  console.log(`Edge ${browser.version()} passed dist checks at 360×800 and 1280×800`)
} finally {
  await browser.close()
}
