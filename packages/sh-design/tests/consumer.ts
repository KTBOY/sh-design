import { createApp, h } from 'vue'
import ImageOnly from 'sh-design/lazy-image'
import ScrollOnly from 'sh-design/seamless-scroll'
import SkeletonOnly, { vSkeleton as directive } from 'sh-design/skeleton'
import WaterfallOnly from 'sh-design/waterfall'
import ShDesign, {
  ShLazyImage,
  ShSeamlessScroll,
  ShSkeleton,
  ShWaterfall,
  vSkeleton,
  type LazyImageLoader,
  type WaterfallInstance,
  type SeamlessScrollInstance
} from 'sh-design'
const app = createApp({})
const components: [
  typeof ShLazyImage,
  typeof ShSeamlessScroll,
  typeof ShSkeleton,
  typeof ShWaterfall,
  typeof vSkeleton
] = [ImageOnly, ScrollOnly, SkeletonOnly, WaterfallOnly, directive]
export { components }
app.use(ShDesign).use(ShSkeleton).directive('skeleton', vSkeleton)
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
