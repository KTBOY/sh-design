import type { PropType } from 'vue'
import type { PublicProps } from '../../../utils/public-props'

export interface ImageViewerPayload {
  index: number
  url: string
}

export const dialogProps = {
  /** URLs to preview; more than one enables prev/next navigation. */
  urlList: {
    type: Array as PropType<string[]>,
    required: true
  },
  /** Index of `urlList` shown initially. */
  initialIndex: {
    type: Number,
    default: 0
  },
  /** Zoom multiplier per zoom step (applied multiplicatively). */
  zoomRate: {
    type: Number,
    default: 1.2
  },
  /** Minimum zoom scale. */
  minScale: {
    type: Number,
    default: 0.2
  },
  /** Maximum zoom scale. */
  maxScale: {
    type: Number,
    default: 7
  },
  /** Close the viewer when pressing ESC. */
  closeOnPressEscape: {
    type: Boolean,
    default: true
  },
  /** Close the viewer when clicking the dark backdrop. */
  hideOnClickModal: {
    type: Boolean,
    default: true
  },
  /** Alternative text for the previewed image. */
  alt: {
    type: String,
    default: ''
  }
} as const

export const imageViewerProps = {
  modelValue: { type: Boolean, default: false },
  ...dialogProps
}

export type ImageViewerPublicProps = PublicProps<typeof imageViewerProps>
