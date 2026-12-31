import assert from 'node:assert/strict'
import process from 'node:process'
import { createRequire } from 'node:module'
import { readFileSync, writeFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { fileURLToPath } from 'node:url'
import { build, normalizePath } from 'vite'
import * as lib from 'sh-design'
import { createSSRApp, h } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { fixture } from './ssr-fixture.mjs'

const legacyEntries = {
  ShLazyImage: 'lazy-image',
  ShSeamlessScroll: 'seamless-scroll',
  ShSkeleton: 'skeleton',
  ShWaterfall: 'waterfall'
}
// Keep the original 0.2.0 snapshot immutable. New public exports are reviewed separately.
const additions = { ShConfigProvider: 'config-provider', ShImageViewer: 'image-viewer' }
const entries = { ...legacyEntries, ...additions }
const names = Object.keys(entries)
const snapshot = {
  exports: Object.keys(lib)
    .filter((name) => !Object.hasOwn(additions, name))
    .sort(),
  components: {}
}
for (const name of Object.keys(legacyEntries)) {
  const component = lib[name]
  const props = {}
  for (const [key, spec] of Object.entries(component.props)) {
    const value = spec.default
    props[key] = {
      type: [spec.type].flat().map((t) => t.name),
      required: !!spec.required,
      default: typeof value === 'function' ? value() : value
    }
  }
  snapshot.components[name] = { props, emits: Object.keys(component.emits ?? {}).sort() }
  const html = await renderToString(createSSRApp({ render: () => h(component) }))
  assert.ok(html.includes('sh-'), name)
}
const events = []
const initial = await renderToString(fixture(events))
assert.match(initial, /<img [^>]*src="\/image\.svg"/)
assert.match(initial, /<img [^>]*src="\/broken\.svg"/)
assert.match(initial, /SSR card 17/)
assert.match(initial, /SSR card 23/)
assert.deepEqual(events, [])
let calls = 0
for (const props of [
  { lazy: 'observer', src: '/deferred.svg' },
  { src: '/deferred.svg', loader: async () => String(++calls) }
]) {
  assert.doesNotMatch(await renderToString(h(lib.ShLazyImage, props)), /deferred\.svg/)
}
assert.equal(calls, 0)
assert.doesNotMatch(
  await renderToString(h(lib.ShWaterfall, { items: ['a'] }, { item: () => 'client only' })),
  /client only/
)

// Delay the child render so both requests have entered setup before either reads the locale.
const delayedEmpty = {
  async setup() {
    await Promise.resolve()
    return () => h(lib.ShWaterfall)
  }
}
function configured(props, content = () => h(delayedEmpty)) {
  return renderToString(createSSRApp(() => h(lib.ShConfigProvider, props, { default: content })))
}
const [english, chinese] = await Promise.all([
  configured({ locale: 'en-US', theme: 'dark', tokens: { '--sh-color-primary': '#336699' } }),
  configured({ locale: 'zh-CN' })
])
assert.match(english, /sh-config-provider/)
assert.match(english, /data-sh-theme="dark"/)
assert.match(english, /--sh-color-primary:\s*#336699/)
assert.match(english, /No data/)
assert.doesNotMatch(english, /暂无数据/)
assert.match(chinese, /暂无数据/)
assert.doesNotMatch(chinese, /No data|#336699|data-sh-theme="dark"/)
assert.match(await renderToString(h(lib.ShWaterfall)), /暂无数据/)

const nested = await configured({ locale: 'en-US' }, () => [
  h(lib.ShWaterfall),
  h(lib.ShConfigProvider, { messages: { preview: 'View' } }, () => h(lib.ShWaterfall)),
  h(lib.ShConfigProvider, { locale: 'zh-CN' }, () => h(lib.ShWaterfall)),
  h(lib.ShConfigProvider, { messages: { empty: 'No records' } }, () => [
    h(lib.ShWaterfall),
    h(lib.ShWaterfall, { emptyText: 'Explicit text' })
  ]),
  h(lib.ShWaterfall)
])
assert.deepEqual(nested.match(/No data|暂无数据|No records|Explicit text/g), [
  'No data',
  'No data',
  '暂无数据',
  'No records',
  'Explicit text',
  'No data'
])

const path = new URL('./api.json', import.meta.url)
if (process.argv.includes('--record'))
  writeFileSync(path, JSON.stringify(snapshot, null, 2) + '\n', { flag: 'wx' })
const legacy = JSON.parse(readFileSync(path, 'utf8'))
assert.deepEqual(JSON.parse(JSON.stringify(snapshot)), legacy)
const expectedExports = [...legacy.exports, ...Object.keys(additions)].sort()
assert.deepEqual(Object.keys(lib).sort(), expectedExports)
assert.deepEqual(Object.keys(lib.ShConfigProvider.props).sort(), [
  'locale',
  'messages',
  'theme',
  'tokens'
])
const { props: viewerProps, emits: viewerEmits } = lib.ShImageViewer
assert.deepEqual(Object.keys(viewerProps).sort(), [
  'alt',
  'closeOnPressEscape',
  'hideOnClickModal',
  'initialIndex',
  'maxScale',
  'minScale',
  'modelValue',
  'urlList',
  'zoomRate'
])
assert.equal(viewerProps.modelValue.default, false)
assert.equal(viewerProps.urlList.required, true)
assert.deepEqual(
  (Array.isArray(viewerEmits) ? [...viewerEmits] : Object.keys(viewerEmits)).sort(),
  ['close', 'switch', 'update:modelValue']
)
for (const modelValue of [false, true]) {
  const context = {}
  const html = await renderToString(
    h(lib.ShImageViewer, { modelValue, urlList: ['/viewer.svg'] }),
    context
  )
  assert.doesNotMatch(html, /sh-image-viewer|viewer\.svg|teleport start/)
  assert.deepEqual(Object.keys(context.teleports ?? {}), [])
}
console.log('Public API and SSR OK')

const require = createRequire(import.meta.url)
const cjs = require('sh-design')
assert.deepEqual(Object.keys(cjs).sort(), expectedExports)
for (const [name, slug] of Object.entries(entries)) {
  const path = 'sh-design/' + slug
  for (const [root, component] of [
    [lib, await import(path)],
    [cjs, require(path)]
  ]) {
    assert.equal(component.default, root[name], path)
    assert.equal(component[name], root[name], path)
    if (slug === 'skeleton') assert.equal(component.vSkeleton, root.vSkeleton)
  }
  const styles = readFileSync(require.resolve(path + '/style.css'), 'utf8')
  assert.ok(styles.includes('--sh-color-primary'), slug)
  assert.ok(styles.includes('.sh-' + slug), slug)
  if (slug === 'waterfall' || slug === 'lazy-image')
    assert.ok(styles.includes('.sh-image-viewer'), slug)
  if (slug === 'image-viewer') assert.doesNotMatch(styles, /\.sh-lazy-image|\.sh-waterfall/)
  if (slug === 'skeleton') assert.ok(styles.includes('.sh-skeleton-deep'), slug)
}

const viewerEntry = normalizePath(fileURLToPath(import.meta.resolve('sh-design/image-viewer')))
for (const name of [...names, 'default']) {
  const id = '\0sh-consumer'
  const result = await build({
    root: fileURLToPath(new URL('../', import.meta.url)),
    configFile: false,
    logLevel: 'error',
    plugins: [
      {
        name: 'consumer',
        resolveId(source) {
          if (source === id) return id
          if (source === 'sh-design')
            return { id: fileURLToPath(import.meta.resolve('sh-design')), moduleSideEffects: false }
        },
        load(source) {
          if (source === id) return 'export {' + name + '} from "sh-design"'
        }
      }
    ],
    build: {
      write: false,
      minify: 'esbuild',
      rollupOptions: { input: id, external: ['vue'], preserveEntrySignatures: 'strict' }
    }
  })
  const chunks = result.output.filter((chunk) => chunk.type === 'chunk')
  const code = chunks.map((chunk) => chunk.code).join('')
  // The shared preview dialog is also used by LazyImage. Check the independent
  // viewer entry itself, in addition to retaining the component name assertions.
  const viewerIncluded = chunks.some((chunk) =>
    Object.entries(chunk.modules).some(
      ([id, info]) => normalizePath(id) === viewerEntry && info.renderedLength > 0
    )
  )
  const included = names.filter((n) => code.includes(n))
  const expected =
    name === 'default' ? names : name === 'ShWaterfall' ? ['ShLazyImage', name] : [name]
  assert.deepEqual(included, expected, name)
  assert.equal(viewerIncluded, expected.includes('ShImageViewer'), name + ' viewer entry')
  console.log(name, gzipSync(code).length, 'bytes gzip', included.join(','))
}
