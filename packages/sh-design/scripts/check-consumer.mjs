import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import * as esm from 'sh-design'
const require = createRequire(import.meta.url)
const required = ['ShLazyImage', 'ShSeamlessScroll', 'ShSkeleton', 'ShWaterfall']
const cjs = require('sh-design')
const pkg = require('sh-design/package.json')
const { createSSRApp } = require('vue')
const fs = require('node:fs')

assert.equal(pkg.exports['.'].types, pkg.types, 'Declaration entry mismatch')
assert.ok(fs.statSync(new URL('../' + pkg.types, import.meta.url)).size, pkg.types)
for (const path of ['sh-design/style.css', 'sh-design/dist/style.css']) {
  assert.ok(fs.statSync(require.resolve(path)).size, path)
}
const names = new Set(required)
for (const lib of [esm, cjs]) {
  for (const [name, value] of Object.entries(lib)) {
    if (/^Sh[A-Z]/.test(name) && typeof value?.install === 'function') names.add(name)
  }
}

for (const lib of [esm, cjs]) {
  assert.equal(lib.version, pkg.version)
  const app = createSSRApp({}).use(lib.default)
  for (const name of names) {
    assert.ok(lib[name], name)
    assert.equal(app.component(name), lib[name], name)
    assert.equal(createSSRApp({}).use(lib[name]).component(name), lib[name], name)
  }
  assert.ok(lib.vSkeleton)
  assert.equal(app.directive('Skeleton'), lib.vSkeleton)
}
console.log('ESM + CJS, Vue registration, directive, CSS, declaration entry OK', pkg.version)
