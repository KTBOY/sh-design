import assert from 'node:assert/strict'

export async function verifyConfig(page) {
  const result = await page.evaluate(async () => {
    const { createApp, h, nextTick, ref } = await import('vue')
    const { ShConfigProvider, ShLazyImage, ShSkeleton, ShWaterfall } = await import('sh-design')
    const host = document.createElement('div')
    host.style.cssText = 'position:fixed;top:0;left:0;width:260px'
    document.body.append(host)
    const english = ref(true)
    const override = ref(true)
    const app = createApp(() =>
      h(
        ShConfigProvider,
        english.value
          ? { locale: 'en-US', theme: 'dark', tokens: { '--sh-image-viewer-z-index': 3234 } }
          : {},
        () => [
          h(ShSkeleton, { rows: 1 }),
          h(ShWaterfall, { finished: true, style: 'height:40px' }),
          h(ShLazyImage, { src: '/broken.svg', lazy: false, height: 32 }),
          h(ShLazyImage, { src: '/broken.svg', lazy: false, height: 32, errorText: 'Custom' }),
          ...[true, '加载失败', false, null, ''].map((errorText) =>
            h(ShLazyImage, { src: '/broken.svg', lazy: false, height: 32, 'error-text': errorText })
          ),
          h(
            ShConfigProvider,
            override.value
              ? {
                  theme: 'light',
                  messages: { preview: 'Open picture' },
                  tokens: { '--sh-image-viewer-mask': 'rgb(11, 22, 33)' }
                }
              : {},
            () => [
              h(ShSkeleton, { rows: 1 }),
              h(ShLazyImage, { src: '/image.svg', lazy: false, preview: true, height: 64 })
            ]
          )
        ]
      )
    )
    app.mount(host)
    await Promise.allSettled([...host.querySelectorAll('img')].map((img) => img.decode()))
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
    const mask = host.querySelector('.sh-lazy-image__preview-mask')
    mask.click()
    await nextTick()
    const read = () => {
      const viewer = document.querySelector('.sh-image-viewer')
      return {
        preview: mask.textContent.trim(),
        empty: host.querySelector('.sh-waterfall__empty').textContent.trim(),
        errors: [...host.querySelectorAll('.sh-lazy-image__error-text')].map(
          (el) => el.textContent
        ),
        skeletons: [...host.querySelectorAll('.sh-skeleton__row')].map(
          (el) => getComputedStyle(el).backgroundImage
        ),
        title: viewer.getAttribute('aria-label'),
        zIndex: getComputedStyle(viewer).zIndex,
        backdrop: getComputedStyle(viewer).backgroundColor,
        theme: viewer.dataset.shTheme ?? null
      }
    }
    const before = read()
    override.value = false
    await nextTick()
    const inherited = read()
    english.value = false
    await nextTick()
    const restored = read()
    app.unmount()
    host.remove()
    return { before, inherited, restored }
  })
  const { before, inherited, restored } = result
  assert.equal(before.empty, 'No data')
  assert.deepEqual(before.errors, ['Failed to load', 'Custom', 'Failed to load', '加载失败'])
  assert.equal(before.preview, 'Open picture')
  assert.equal(before.title, 'Image preview')
  assert.equal(before.zIndex, '3234')
  assert.equal(before.backdrop, 'rgb(11, 22, 33)')
  assert.equal(before.theme, 'light')
  assert.notEqual(before.skeletons[0], before.skeletons[1])
  assert.equal(inherited.preview, 'Preview')
  assert.equal(inherited.theme, 'dark')
  assert.equal(inherited.skeletons[0], inherited.skeletons[1])
  assert.equal(restored.theme, null)
  assert.equal(restored.skeletons[0], before.skeletons[1])
  assert.equal(restored.title, '图片预览')
  assert.equal(restored.zIndex, '2000')
  assert.equal(restored.backdrop, 'rgba(0, 0, 0, 0.5)')
  assert.deepEqual(restored.errors, ['加载失败', 'Custom', '加载失败', '加载失败'])
  assert.equal(restored.empty, '暂无数据')
}
