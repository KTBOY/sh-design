import { resolve } from 'node:path'
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import dts from 'vite-plugin-dts'

// https://vitejs.dev/config/build-options.html#build-lib
export default defineConfig({
  plugins: [
    vue(),
    dts({
      // Emit type declarations mirroring the `src` structure into `dist`.
      entryRoot: 'src',
      outDir: 'dist',
      // Generate a single `dist/index.d.ts` entry that matches package.json `types`.
      insertTypesEntry: true,
      tsconfigPath: resolve(__dirname, 'tsconfig.json'),
      // Only build declarations for the library source.
      include: ['src/**/*.ts', 'src/**/*.vue']
    })
  ],
  build: {
    // Keep readable output; consumers do their own minification.
    minify: false,
    lib: {
      entry: {
        'sh-design': resolve(__dirname, 'src/index.ts'),
        'config-provider': resolve(__dirname, 'src/components/config-provider/index.ts'),
        'image-viewer': resolve(__dirname, 'src/components/image-viewer/index.ts'),
        'lazy-image': resolve(__dirname, 'src/components/lazy-image/index.ts'),
        'seamless-scroll': resolve(__dirname, 'src/components/seamless-scroll/index.ts'),
        skeleton: resolve(__dirname, 'src/components/skeleton/index.ts'),
        waterfall: resolve(__dirname, 'src/components/waterfall/index.ts')
      },
      name: 'ShDesign',
      formats: ['es', 'cjs'],
      fileName: (format, entryName) => `${entryName}.${format === 'es' ? 'js' : 'cjs'}`,
      cssFileName: 'style'
    },
    rollupOptions: {
      // Do not bundle Vue; consumers provide it.
      external: ['vue'],
      output: {
        globals: {
          vue: 'Vue'
        },
        exports: 'named'
      }
    }
  }
})
