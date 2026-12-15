import assert from 'node:assert/strict'
import process from 'node:process'
import { createRequire } from 'node:module'
import { readFileSync, writeFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { fileURLToPath } from 'node:url'
import { build } from 'vite'
import * as lib from 'sh-design'
import { createSSRApp, h } from 'vue'
import { renderToString } from 'vue/server-renderer'

const entries = {
  ShLazyImage: 'lazy-image',
  ShSeamlessScroll: 'seamless-scroll',
  ShSkeleton: 'skeleton',
  ShWaterfall: 'waterfall'
}
const names = Object.keys(entries)
const snapshot = { exports: Object.keys(lib).sort(), components: {} }
for (const name of names) {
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
const path = new URL('./api.json', import.meta.url)
if (process.argv.includes('--record'))
  writeFileSync(path, JSON.stringify(snapshot, null, 2) + '\n', { flag: 'wx' })
assert.deepEqual(JSON.parse(JSON.stringify(snapshot)), JSON.parse(readFileSync(path, 'utf8')))
console.log('Public API and SSR OK')

const require = createRequire(import.meta.url)
const cjs = require('sh-design')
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
  if (slug === 'skeleton') assert.ok(styles.includes('.sh-skeleton-deep'), slug)
}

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
  const code = result.output
    .filter((chunk) => chunk.type === 'chunk')
    .map((chunk) => chunk.code)
    .join('')
  const included = names.filter((n) => code.includes(n))
  const expected =
    name === 'default' ? names : name === 'ShWaterfall' ? ['ShLazyImage', name] : [name]
  assert.deepEqual(included, expected, name)
  console.log(name, gzipSync(code).length, 'bytes gzip', included.join(','))
}
