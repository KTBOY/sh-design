import assert from 'node:assert/strict'

export async function verifyKeyboard(page, touch) {
  await page.mouse.move(330, 740)
  await page.evaluate(async () => {
    const { createApp, h, nextTick, ref, withDirectives } = await import('vue')
    const { ShLazyImage, ShSeamlessScroll, ShWaterfall, vSkeleton } = await import('sh-design')
    const host = document.createElement('div')
    host.id = 'controls'
    host.style.cssText = 'position:fixed;top:0;left:0;width:280px;z-index:100;background:white'
    document.body.append(host)
    const events = []
    const loading = ref(true)
    const items = [{ id: 1, src: '/image.svg', alt: 'Blue tile' }]
    const feed = {
      items,
      finished: true,
      animate: false,
      style: 'height:120px',
      onItemClick: ({ index }) => events.push(index)
    }
    const app = createApp(() => [
      h('button', { id: 'start' }, 'Start'),
      h(ShLazyImage, { src: '/image.svg', height: 72, preview: true, alt: 'Photo' }),
      h(ShSeamlessScroll, { style: 'height:50px', speed: 10 }, () =>
        h('div', { style: 'height:100px' }, [h('button', 'Notice')])
      ),
      h('button', { id: 'after-scroll' }, 'Continue'),
      h(ShWaterfall, { ...feed, id: 'default-feed' }),
      h(
        ShWaterfall,
        { ...feed, id: 'custom-feed' },
        {
          item: () =>
            h(
              'button',
              {
                onClick(e) {
                  e.stopPropagation()
                  events.push('custom')
                }
              },
              'Details'
            )
        }
      ),
      withDirectives(
        h('section', { id: 'pending' }, [
          h('button', { onClick: () => events.push('submit') }, 'Submit')
        ]),
        [[vSkeleton, loading.value, undefined, { deep: true }]]
      ),
      h('button', { id: 'end' }, 'End')
    ])
    app.mount(host)
    await nextTick()
    window.controlTest = {
      events,
      ready() {
        loading.value = false
      },
      dispose() {
        app.unmount()
        host.remove()
        delete window.controlTest
      }
    }
  })
  const press = (key) => page.keyboard.press(key)
  const focused = (selector) =>
    page.waitForFunction((value) => document.activeElement?.matches(value), selector, {
      timeout: 3000
    })
  const mask = '#controls .sh-lazy-image__preview-mask'
  await page.locator(mask).waitFor()
  await page.locator('#start').focus()
  await press('Tab')
  await focused(mask)
  assert.equal(await page.locator(mask).getAttribute('role'), 'button')
  for (const action of ['Enter', 'Space']) {
    await press(action)
    await focused('.sh-image-viewer')
    await press('Tab')
    await focused('.sh-image-viewer__close')
    await press('Shift+Tab')
    await focused('.sh-image-viewer__toolbar button:last-child')
    await press('Tab')
    await focused('.sh-image-viewer__close')
    await press('Escape')
    await focused(mask)
    assert.equal(await page.evaluate(() => document.body.style.overflow), '')
  }
  if (touch) {
    await page.locator(mask).tap()
    const target = page.locator('.sh-image-viewer__img')
    await target.waitFor()
    const { x, y, width, height } = await target.boundingBox()
    const session = await page.context().newCDPSession(page)
    const move = (type, dx) =>
      session.send('Input.dispatchTouchEvent', {
        type,
        touchPoints: type === 'touchEnd' ? [] : [{ x: x + width / 2 + dx, y: y + height / 2 }]
      })
    await move('touchStart', 0)
    await move('touchMove', 32)
    await move('touchEnd', 32)
    await session.detach()
    assert.match(await target.getAttribute('style'), /translate3d\(32px/)
    await page.locator('.sh-image-viewer__close').tap()
    await page.locator('.sh-image-viewer').waitFor({ state: 'detached', timeout: 3000 })
  }
  const track = page.locator('#controls .sh-seamless-scroll__track')
  const clone = track.locator('[aria-hidden="true"]').first()
  assert.equal(await clone.locator('button').getAttribute('tabindex'), '-1')
  const dynamic = await clone.evaluate(async (el) => {
    const link = document.createElement('a')
    link.href = '#'
    el.append(link)
    await Promise.resolve()
    const index = link.tabIndex
    link.remove()
    return index
  })
  assert.equal(dynamic, -1)
  const original = track.locator('.sh-seamless-scroll__content').first()
  await original.locator('button').focus()
  const paused = await track.evaluate((el) => el.style.transform)
  await page.evaluate(
    () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
  )
  assert.equal(await track.evaluate((el) => el.style.transform), paused)
  await press('Tab')
  await focused('#after-scroll')
  await page.waitForFunction(
    (previous) =>
      document.querySelector('#controls .sh-seamless-scroll__track').style.transform !== previous,
    paused,
    { timeout: 3000 }
  )
  await press('Tab')
  await focused('#default-feed .sh-waterfall__item[role=button]')
  assert.equal(
    await page.locator('#default-feed [role=button]').getAttribute('aria-label'),
    'Blue tile'
  )
  await press('Enter')
  await press('Space')
  await press('Tab')
  await focused('#custom-feed button')
  await press('Enter')
  await press('Tab')
  await focused('#end')
  const button = page.locator('#pending button')
  assert.equal(await button.evaluate((el) => !!el.closest('[inert]')), true)
  await button.evaluate((el) => el.click())
  const box = await button.boundingBox()
  await page.mouse.click(box.x + 4, box.y + 4)
  assert.deepEqual(await page.evaluate(() => window.controlTest.events), [0, 0, 'custom'])
  await page.evaluate(() => window.controlTest.ready())
  await button.click()
  assert.equal(await button.evaluate((el) => !!el.closest('[inert]')), false)
  assert.deepEqual(await page.evaluate(() => window.controlTest.events), [0, 0, 'custom', 'submit'])
  await page.evaluate(() => window.controlTest.dispose())
  const restored = await page.evaluate(async () => {
    const { vSkeleton } = await import('sh-design')
    const host = document.createElement('section')
    host.setAttribute('aria-busy', 'false')
    host.setAttribute('inert', '')
    host.textContent = 'original'
    document.body.append(host)
    vSkeleton.mounted(host, { value: true, modifiers: { deep: true } })
    vSkeleton.beforeUnmount(host)
    host.remove()
    return [host.hasAttribute('inert'), host.getAttribute('aria-busy')]
  })
  assert.deepEqual(restored, [true, 'false'])
}
