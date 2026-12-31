import { createApp, h } from 'vue'
import ProviderOnly, {
  type ConfigProviderPublicProps as ProviderInput,
  type ShLocale as ProviderLocale,
  type ShMessages as ProviderMessages,
  type ShTheme as ProviderTheme,
  type ShTokens as ProviderTokens
} from 'sh-design/config-provider'
import ViewerOnly, {
  type ImageViewerInstance as ViewerInstance,
  type ImageViewerPayload as ViewerPayload,
  type ImageViewerPublicProps as ViewerInput
} from 'sh-design/image-viewer'
import ImageOnly, { type LazyImagePublicProps as ImageInput } from 'sh-design/lazy-image'
import ScrollOnly, {
  type SeamlessScrollPublicProps as ScrollInput
} from 'sh-design/seamless-scroll'
import SkeletonOnly, {
  vSkeleton as directive,
  type SkeletonPublicProps as SkeletonInput
} from 'sh-design/skeleton'
import WaterfallOnly, { type WaterfallPublicProps as WaterfallInput } from 'sh-design/waterfall'
import ShDesign, {
  ShConfigProvider,
  ShImageViewer,
  ShLazyImage,
  ShSeamlessScroll,
  ShSkeleton,
  ShWaterfall,
  vSkeleton,
  type ConfigProviderPublicProps,
  type ImageViewerInstance,
  type ImageViewerPayload,
  type ImageViewerPublicProps,
  type ShLocale,
  type ShMessages,
  type ShTheme,
  type ShTokens,
  type LazyImageLoader,
  type LazyImagePublicProps,
  type SeamlessScrollPublicProps,
  type SkeletonPublicProps,
  type WaterfallPublicProps,
  type WaterfallInstance,
  type SeamlessScrollInstance
} from 'sh-design'
const app = createApp({})
const components: [
  typeof ShConfigProvider,
  typeof ShImageViewer,
  typeof ShLazyImage,
  typeof ShSeamlessScroll,
  typeof ShSkeleton,
  typeof ShWaterfall,
  typeof vSkeleton
] = [ProviderOnly, ViewerOnly, ImageOnly, ScrollOnly, SkeletonOnly, WaterfallOnly, directive]
export { components }
app.use(ShDesign).use(ShSkeleton).use(ProviderOnly).use(ViewerOnly).directive('skeleton', vSkeleton)
const loader: LazyImageLoader = async () => new Blob([])
h(ShLazyImage, { loader, lazy: 'observer', preview: true })
h(ShSeamlessScroll, { direction: 'up', speed: 20 })
h(ShSkeleton, { loading: true, rows: 3 })
h(ShWaterfall, { items: [{ id: 1, src: 'a' }], cols: 2, animate: { once: true } })
export function legacy(w: WaterfallInstance, s: SeamlessScrollInstance) {
  w.relayout()
  w.check()
  w.scrollTo(0, true)
  s.reset()
}

const image: LazyImagePublicProps = { src: '/hero.jpg' }
const scroll: SeamlessScrollPublicProps = { direction: 'up' }
const skeleton: SkeletonPublicProps = { loading: true }
const waterfall: WaterfallPublicProps = { items: [{ id: 1, src: '/hero.jpg' }] }
export const inputs: [ImageInput, ScrollInput, SkeletonInput, WaterfallInput] = [
  image,
  scroll,
  skeleton,
  waterfall
]

// @ts-expect-error Public inputs must retain the component's literal choices.
export const invalidLazy: ImageInput = { lazy: 'immediate' }
// @ts-expect-error Invalid directions must remain rejected.
export const invalidScroll: ScrollInput = { direction: 'sideways' }
// @ts-expect-error Rows are numeric.
export const invalidSkeleton: SkeletonInput = { rows: 'three' }
// @ts-expect-error Layout has a closed set of supported values.
export const invalidWaterfall: WaterfallInput = { layout: 'auto' }

const locale: ShLocale = 'en-US'
const theme: ShTheme = 'dark'
const messages: Partial<ShMessages> = {
  empty: 'No results',
  imageError: 'Unavailable',
  preview: 'View'
}
const tokens: ShTokens = { '--sh-color-primary': '#336699' }
export const providerValues: [
  ProviderLocale,
  ProviderTheme,
  Partial<ProviderMessages>,
  ProviderTokens
] = [locale, theme, messages, tokens]
const config: ConfigProviderPublicProps = { locale, theme, messages, tokens }
export const providerInput: ProviderInput = config
h(ShConfigProvider, providerInput, { default: () => h(ShWaterfall, { items: [] }) })
h(ProviderOnly, { locale: 'zh-CN', theme: 'light', messages: { empty: '暂无结果' } })
// @ts-expect-error Only supported locale identifiers are allowed.
export const invalidLocale: ProviderInput = { locale: 'xx-YY' }
// @ts-expect-error Messages must be text.
export const invalidMessage: ConfigProviderPublicProps = { messages: { empty: 42 } }
// @ts-expect-error Tokens must be scoped to sh-design.
export const invalidToken: ProviderTokens = { '--other-color': '#336699' }

const viewer: ImageViewerPublicProps = { urlList: ['/first.jpg', '/second.jpg'] }
const viewerInput: ViewerInput = viewer
h(ShImageViewer, {
  ...viewerInput,
  modelValue: true,
  initialIndex: 1,
  zoomRate: 1.5,
  minScale: 0.5,
  maxScale: 5,
  closeOnPressEscape: true,
  hideOnClickModal: false,
  alt: 'Gallery',
  'onUpdate:modelValue': (open: boolean) => open,
  onClose: (payload: ImageViewerPayload) => payload.url,
  onSwitch: (payload: ViewerPayload) => payload.index
})
export function viewerEvents(instance: ImageViewerInstance, payload: ImageViewerPayload) {
  const local: ViewerInstance = instance
  const selected: ViewerPayload = payload
  local.$emit('switch', selected)
  local.$emit('update:modelValue', false)
  local.$emit('close', selected)
}
// @ts-expect-error The URL list is required even when the viewer is closed.
export const missingList: ViewerInput = { modelValue: false }
// @ts-expect-error The public API accepts a list of URLs, not a single URL.
export const invalidList: ImageViewerPublicProps = { urlList: '/first.jpg' }
// @ts-expect-error Both the active index and the URL are required in viewer events.
export const invalidPayload: ImageViewerPayload = { index: 0 }
