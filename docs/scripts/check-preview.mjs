// Run after docs:build. Use the same local VitePress preview as docs:preview.
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import process from 'node:process'
import { serve } from 'vitepress'

const require = createRequire(import.meta.url)
const { chromium } = require(
  resolve(
    process.env.SH_DESIGN_PLAYWRIGHT_PATH ??
      join(tmpdir(), 'sh-design-browser', 'node_modules', 'playwright-core')
  )
)
const root = fileURLToPath(new URL('../', import.meta.url))
const server = await serve({ root, port: 43179 })
let browser
try {
  const base = 'http://localhost:' + server.server.address().port + '/sh-design/'
  browser = await chromium.launch({ channel: 'msedge', headless: true })
  for (const width of [360, 1280]) {
    const page = await browser.newPage({ viewport: { width, height: 800 } })
    const errors = []
    async function capture(selector, name) {
      const output = process.env.SH_DESIGN_CAPTURE_DIR
      if (!output) return
      const region = page.locator(selector)
      await page.mouse.move(1, 1)
      await region.scrollIntoViewIfNeeded()
      await region.evaluate((el) =>
        Promise.all([...el.querySelectorAll('img')].map((img) => img.decode()))
      )
      await region.screenshot({
        path: join(output, name + '-' + width + '.png'),
        animations: 'disabled'
      })
    }
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('console', (message) => {
      if (message.type() === 'error' || /hydration.*mismatch/i.test(message.text()))
        errors.push(message.text())
    })
    page.on('response', (r) => {
      if (r.url().startsWith(base) && r.status() >= 400) errors.push(r.url())
    })
    // Examples request remote photos. Use an offline image to test layout deterministically.
    await page.route('**/*', (route) => {
      if (route.request().url().startsWith(base)) return route.continue()
      if (route.request().resourceType() === 'image')
        return route.fulfill({
          contentType: 'image/svg+xml',
          body: '<svg xmlns="http://www.w3.org/2000/svg" width="300" height="200"/>'
        })
      return route.fulfill({ status: 204 })
    })
    const pages = [
      'guide/quickstart',
      'components/lazy-image',
      'components/seamless-scroll',
      'components/skeleton',
      'components/waterfall',
      'components/config-provider',
      'components/image-viewer',
      ...process.argv.slice(2)
    ]
    async function check() {
      await page.locator('.vp-doc h1').first().waitFor()
      await page.waitForFunction(() => document.querySelector('#app')?.__vue_app__)
      const measured = await page.evaluate(() => document.documentElement.scrollWidth)
      assert.equal(measured, width, page.url() + ' overflows at ' + width + ': ' + measured)
    }
    for (const path of pages) {
      await page.goto(base + path + '.html')
      await check()
      if (path === 'components/config-provider') {
        const demo = page.locator('.sh-config-doc')
        const press = (name) => demo.getByRole('button', { name, exact: true }).click()
        await press('深色')
        await press('English')
        await press('自定义内层')
        const empty = demo.locator('.sh-waterfall__empty')
        assert.deepEqual(await empty.allTextContents(), ['No data', 'No comments yet'])
        await capture('.sh-config-doc', 'config')
        await press('清除内层覆盖')
        assert.deepEqual(await empty.allTextContents(), ['No data', 'No data'])
        await press('恢复默认')
        assert.deepEqual(await empty.allTextContents(), ['暂无数据', '暂无数据'])
      }
      if (path === 'components/image-viewer') {
        await capture('.sh-viewer-demo', 'gallery')
        await page.locator('.sh-viewer-demo__thumb').nth(1).click()
        const viewer = page.locator('.sh-image-viewer')
        await viewer.waitFor()
        const image = viewer.locator('img')
        await image.evaluate((el) => el.decode())
        assert.match(await image.getAttribute('src'), /night\/cover\.webp/)
        await page.keyboard.press('ArrowRight')
        await image.evaluate((el) => el.decode())
        assert.match(await image.getAttribute('src'), /day\/system\.webp/)
        await page.keyboard.press('Escape')
        await viewer.waitFor({ state: 'detached' })
        await page.locator('.sh-viewer-demo__open').click()
        await viewer.waitFor()
        assert.match(await image.getAttribute('src'), /day\/system\.webp/)
        await viewer.locator('.sh-image-viewer__close').click()
        await viewer.waitFor({ state: 'detached' })
      }
    }
    await page.reload()
    await check()
    const before = page.url()
    const next = page.locator('.VPSidebar a[href*="/components/lazy-image"]').first()
    await next.evaluate((el) => el.click())
    await page.waitForURL(/components\/lazy-image/)
    await check()
    await page.goBack()
    await page.waitForURL(before)
    await check()
    assert.deepEqual([...new Set(errors)], [])
    console.log(width, pages.join(', '), 'reload, navigate and back OK')
    await page.close()
  }
} finally {
  await browser?.close()
  server.server.close()
}
