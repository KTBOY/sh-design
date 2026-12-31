import { writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import vue from '@vitejs/plugin-vue'
import { build, normalizePath } from 'vite'

const root = fileURLToPath(new URL('../', import.meta.url))
const entryId = '\0sh-design-style'

for (const component of [
  'config-provider',
  'image-viewer',
  'lazy-image',
  'seamless-scroll',
  'skeleton',
  'waterfall'
]) {
  // Use the same Vue compiler and root as the JS build so scoped selectors match.
  const styles = component === 'skeleton' ? 'styles/index.css' : 'styles/var.css'
  const source = (path) => JSON.stringify(normalizePath(resolve(root, 'src', path)))
  const result = await build({
    root,
    configFile: false,
    logLevel: 'warn',
    plugins: [
      vue(),
      {
        name: 'sh-design:component-style',
        resolveId(id) {
          if (id === entryId) return entryId
        },
        load(id) {
          if (id !== entryId) return
          return `import ${source(styles)}\nexport { default } from ${source(`components/${component}/index.ts`)}`
        }
      }
    ],
    build: {
      write: false,
      cssCodeSplit: false,
      minify: false,
      lib: { entry: entryId, formats: ['es'], fileName: component },
      rollupOptions: { input: entryId, external: ['vue'] }
    }
  })
  const [bundle] = result
  const style = bundle.output.find((file) => file.type === 'asset' && file.fileName === 'style.css')
  if (!style) throw new Error(`Missing stylesheet for ${component}`)
  await writeFile(resolve(root, 'dist', `${component}.css`), style.source)
}
