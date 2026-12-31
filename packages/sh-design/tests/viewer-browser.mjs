import assert from 'node:assert/strict'

export async function verifyStandaloneViewer(page) {
  await page.evaluate(async () => {
    const { createApp, h, KeepAlive, reactive } = await import('vue')
    const { ShImageViewer, ShLazyImage } = await import('sh-design')
    const host = document.createElement('div')
    host.style.cssText = 'position:fixed;top:0;left:0;width:240px;z-index:100'
    document.body.append(host)
    const events = []
    const state = reactive({ show: false, active: true, list: [] })
    const app = createApp(() => [
      h(
        'button',
        {
          id: 'open-gallery',
          onClick: () => {
            state.show = true
          }
        },
        'Open'
      ),
      h(ShLazyImage, {
        id: 'integrated',
        src: '/image.svg',
        lazy: false,
        preview: true,
        height: 80,
        previewSrcList: ['/image.svg?other', '/image.svg?other2']
      }),
      h(KeepAlive, null, {
        default: () =>
          state.active
            ? h(ShImageViewer, {
                modelValue: state.show,
                'onUpdate:modelValue': (value) => {
                  events.push(['model', value])
                  state.show = value
                },
                initialIndex: 1,
                urlList: state.list,
                onSwitch: (event) => events.push(['switch', event]),
                onClose: (event) => events.push(['close', event])
              })
            : h('div')
      })
    ])
    app.mount(host)
    window.gallery = {
      state,
      events,
      dispose() {
        app.unmount()
        host.remove()
        delete window.gallery
      }
    }
  })
  const change = (patch) =>
    page.evaluate((values) => {
      Object.assign(window.gallery.state, values)
    }, patch)
  const overflow = () => page.evaluate(() => document.body.style.overflow)
  const viewer = page.locator('.sh-image-viewer')
  const current = (url) =>
    page.waitForFunction(
      (src) =>
        document.querySelector('.sh-image-viewer:last-of-type img')?.getAttribute('src') === src,
      url,
      { timeout: 3000 }
    )
  const photos = ['/image.svg?first', '/image.svg?second']
  await page.locator('#open-gallery').click()
  assert.equal(await viewer.count(), 0)
  assert.equal(await overflow(), '')
  await change({ list: photos })
  await current(photos[1])
  assert.equal(await overflow(), 'hidden')
  await page.keyboard.press('ArrowRight')
  await current(photos[0])
  // An application can disable transitions. Once the actual dialog is gone,
  // immediately reopening it must work, even during the old 250ms fallback.
  const motion = await page.addStyleTag({
    content: '.sh-image-viewer-leave-active { transition-duration: 0s !important }'
  })
  await page.keyboard.press('Escape')
  await viewer.waitFor({ state: 'detached' })
  assert.equal(await page.evaluate(() => window.gallery.state.show), false)
  await motion.evaluate((style) => style.remove())
  assert.equal(await page.evaluate(() => document.activeElement.id), 'open-gallery')
  const events = [
    ['switch', { index: 0, url: photos[0] }],
    ['model', false],
    ['close', { index: 0, url: photos[0] }]
  ]
  assert.deepEqual(await page.evaluate(() => window.gallery.events), events)
  await change({ show: true })
  await current(photos[1])
  await change({ list: ['/image.svg?only'] })
  await current('/image.svg?only')
  await change({ list: [] })
  assert.equal(await viewer.count(), 0)
  assert.equal(await overflow(), '')
  await change({ list: photos })
  await current(photos[1])
  await change({ active: false })
  await viewer.waitFor({ state: 'detached' })
  assert.equal(await overflow(), '')
  await change({ active: true })
  await current(photos[1])
  await change({ show: false })
  assert.deepEqual(await page.evaluate(() => window.gallery.events), events)

  // Overlay a second viewer and ensure the underlying one does not react to
  // its keyboard shortcuts or unlock scrolling when removed out of order.
  await page.evaluate(() => document.body.style.setProperty('overflow-x', 'auto', 'important'))
  await page.locator('#integrated .sh-lazy-image__preview-mask').click()
  await current('/image.svg?other')
  await change({ show: true })
  await current(photos[1])
  assert.equal(await viewer.count(), 2)
  await page.keyboard.press('ArrowLeft')
  await current(photos[0])
  assert.equal(await viewer.first().locator('img').getAttribute('src'), '/image.svg?other')
  await change({ show: false })
  assert.equal(await overflow(), 'hidden')
  await page.keyboard.press('Escape')
  await viewer.waitFor({ state: 'detached' })
  await page.waitForFunction(() => document.body.style.overflowX === 'auto')
  const priority = await page.evaluate(() => {
    const style = document.body.style
    const priority = style.getPropertyPriority('overflow-x')
    style.removeProperty('overflow-x')
    window.gallery.dispose()
    return priority
  })
  assert.equal(priority, 'important')
  assert.equal(await overflow(), '')
}
