import { withInstall } from '../../utils/install'
import ImageViewer from './src/image-viewer.vue'

export const ShImageViewer = /* @__PURE__ */ withInstall(ImageViewer)
export default ShImageViewer

export type { ImageViewerPublicProps, ImageViewerPayload } from './src/image-viewer'
export type ImageViewerInstance = InstanceType<typeof ImageViewer>
