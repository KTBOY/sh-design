import type { App, Plugin } from 'vue'
import { makeInstaller } from './utils/install'
import { ShConfigProvider } from './components/config-provider'
import { ShImageViewer } from './components/image-viewer'
import { ShLazyImage } from './components/lazy-image'
import { ShSeamlessScroll } from './components/seamless-scroll'
import { ShSkeleton, vSkeleton } from './components/skeleton'
import { ShWaterfall } from './components/waterfall'
import { version } from './version'

// Bundled styles (design tokens). Consumers importing the built package should
// additionally import 'sh-design/dist/style.css'.
import './styles/index.css'

const components: Plugin[] = [
  ShConfigProvider,
  ShImageViewer,
  ShLazyImage,
  ShSeamlessScroll,
  ShSkeleton,
  ShWaterfall
]

const { install: installComponents } = /* @__PURE__ */ makeInstaller(components)

const install = (app: App): void => {
  installComponents(app)
  app.directive('Skeleton', vSkeleton)
}

/**
 * The sh-design library as a Vue plugin.
 *
 * @example
 * ```ts
 * import { createApp } from 'vue'
 * import ShDesign from 'sh-design'
 * import 'sh-design/dist/style.css'
 *
 * createApp(App).use(ShDesign).mount('#app')
 * ```
 */
const ShDesign = {
  version,
  install
}

export default ShDesign
export { install, version }

// On-demand exports
export * from './components'
export { withInstall, makeInstaller } from './utils'
export type { SFCWithInstall } from './utils'
