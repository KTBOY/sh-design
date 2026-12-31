// Run after a successful library build. No registry, aliases or lifecycle
// scripts: install the actual archive and use the workspace's Vue as peer.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { copyFile, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { dirname, join, resolve } from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'
import { build } from 'vite'

const require = createRequire(import.meta.url)
const root = fileURLToPath(new URL('../../../node_modules/', import.meta.url))
const temp = await mkdtemp(join(root, 'sh-consumer-'))
const npm = (args) =>
  execFileSync('npm', args, {
    cwd: temp,
    shell: process.platform === 'win32',
    stdio: 'inherit'
  })
const slugs = [
  'lazy-image',
  'seamless-scroll',
  'skeleton',
  'waterfall',
  'config-provider',
  'image-viewer'
]
try {
  await writeFile(join(temp, 'package.json'), JSON.stringify({ private: true, type: 'module' }))
  npm([
    'pack',
    '../../packages/sh-design',
    '--offline',
    '--ignore-scripts',
    '--workspaces=false',
    '--silent'
  ])
  const archive = (await readdir(temp)).find((file) => /^sh-design-[\w.-]+\.tgz$/.test(file))
  assert.ok(archive)
  npm([
    'install',
    './' + archive,
    '--offline',
    '--no-audit',
    '--no-fund',
    '--ignore-scripts',
    '--workspaces=false',
    '--legacy-peer-deps',
    '--no-package-lock'
  ])
  const installed = join(temp, 'node_modules', 'sh-design')
  const resolveInstalled = createRequire(join(temp, 'consumer.mjs')).resolve
  assert.equal(dirname(resolveInstalled('sh-design/package.json')), installed)
  const pkg = JSON.parse(await readFile(join(installed, 'package.json'), 'utf8'))
  for (const target of Object.values(pkg.exports)) {
    for (const file of typeof target === 'string' ? [target] : Object.values(target)) {
      assert.ok((await readFile(join(installed, file))).length, file)
    }
  }
  await copyFile(new URL('consumer.ts', import.meta.url), join(temp, 'consumer.ts'))
  for (const [module, mode] of [
    ['ESNext', 'Bundler'],
    ['NodeNext', 'NodeNext']
  ]) {
    execFileSync(
      process.execPath,
      [
        require.resolve('typescript/bin/tsc'),
        '--strict',
        '--noEmit',
        '--target',
        'ES2022',
        '--module',
        module,
        '--moduleResolution',
        mode,
        'consumer.ts'
      ],
      { cwd: temp, stdio: 'inherit' }
    )
  }
  await writeFile(
    join(temp, 'check.mjs'),
    `
    import assert from 'node:assert/strict'
    import { createRequire } from 'node:module'
    import { createSSRApp } from 'vue'
    import plugin, * as lib from 'sh-design'
    const require = createRequire(import.meta.url)
    const app = createSSRApp({}).use(plugin)
    for (const slug of ${JSON.stringify(slugs)}) {
      const path = 'sh-design/' + slug
      const component = (await import(path)).default
      assert.equal(component, lib[component.name])
      assert.equal(component, app.component(component.name))
      assert.equal(require(path).default, require('sh-design')[component.name])
    }
    assert.equal(app.directive('Skeleton'), lib.vSkeleton)
  `
  )
  execFileSync(process.execPath, ['check.mjs'], { cwd: temp, stdio: 'inherit' })
  const input = join(temp, 'entry.js')
  for (const slug of slugs) {
    const name =
      'Sh' +
      slug
        .split('-')
        .map((part) => part[0].toUpperCase() + part.slice(1))
        .join('')
    for (const subpath of [false, true]) {
      const path = 'sh-design' + (subpath ? '/' + slug : '')
      const js = subpath ? 'import component' : 'import { ' + name + ' as component }'
      await writeFile(
        input,
        js + ' from "' + path + '";import "' + path + '/style.css";export default component'
      )
      const built = await build({
        root: temp,
        configFile: false,
        logLevel: 'error',
        build: {
          write: false,
          minify: false,
          rollupOptions: { input, external: ['vue'], preserveEntrySignatures: 'strict' }
        }
      })
      assert.ok(
        built.output.some((f) => f.type === 'chunk' && f.code.includes(name)),
        path
      )
      assert.ok(
        built.output.some((f) => f.type === 'asset' && f.source.includes('.sh-' + slug)),
        path
      )
    }
  }
  console.log(
    archive,
    'installed offline, strict Bundler + NodeNext, ESM + CJS,',
    slugs.length * 2,
    'Vite + CSS cases OK'
  )
} finally {
  // Only the fresh mkdtemp child is disposable, never an existing consumer.
  if (dirname(temp) === resolve(root)) await rm(temp, { recursive: true, force: true })
}
