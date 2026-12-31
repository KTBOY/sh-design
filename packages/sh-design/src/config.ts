import { computed, inject, provide } from 'vue'
import type { ComputedRef, InjectionKey } from 'vue'

export type ShLocale = 'zh-CN' | 'en-US'
export type ShTheme = 'light' | 'dark'
export type ShTokens = Partial<Record<`--sh-${string}`, string | number>>

const zh = {
  imageError: '加载失败',
  preview: '预览',
  previewTitle: '图片预览',
  viewerError: '图片加载失败',
  close: '关闭',
  closePreview: '关闭预览',
  previous: '上一张',
  next: '下一张',
  zoomIn: '放大',
  zoomOut: '缩小',
  original: '原始尺寸',
  fit: '适应窗口',
  toggleSize: '切换适应窗口或原始尺寸',
  wheel: '滚轮',
  space: '空格',
  rotateLeft: '向左旋转',
  rotateRight: '向右旋转',
  empty: '暂无数据'
}

export type ShMessages = typeof zh
const en: ShMessages = {
  imageError: 'Failed to load',
  preview: 'Preview',
  previewTitle: 'Image preview',
  viewerError: 'Failed to load image',
  close: 'Close',
  closePreview: 'Close preview',
  previous: 'Previous',
  next: 'Next',
  zoomIn: 'Zoom in',
  zoomOut: 'Zoom out',
  original: 'Original size',
  fit: 'Fit to window',
  toggleSize: 'Toggle between fit and original size',
  wheel: 'Wheel',
  space: 'Space',
  rotateLeft: 'Rotate left',
  rotateRight: 'Rotate right',
  empty: 'No data'
}

export interface ConfigProviderPublicProps {
  locale?: ShLocale
  theme?: ShTheme
  messages?: Partial<ShMessages>
  tokens?: ShTokens
}

interface Config {
  locale: ComputedRef<ShLocale>
  theme: ComputedRef<ShTheme | undefined>
  tokens: ComputedRef<ShTokens | undefined>
  overrides: ComputedRef<Partial<ShMessages> | undefined>
  messages: ComputedRef<ShMessages>
}

const key: InjectionKey<Config> = Symbol('sh-design-config')
// Immutable default values only. All reactive overrides belong to the provider
// instance so sibling apps, nested providers and SSR requests stay isolated.
const defaults: Config = {
  locale: computed(() => 'zh-CN' as const),
  theme: computed(() => undefined),
  tokens: computed(() => undefined),
  overrides: computed(() => undefined),
  messages: computed(() => zh)
}

export function useShConfig() {
  return inject(key, defaults)
}

export function provideShConfig(props: ConfigProviderPublicProps) {
  const parent = useShConfig()
  const locale = computed(() => props.locale ?? parent.locale.value)
  const theme = computed(() => props.theme ?? parent.theme.value)
  const overrides = computed(() => ({ ...parent.overrides.value, ...props.messages }))
  const tokens = computed(() => {
    if (!props.tokens) return parent.tokens.value
    const result: ShTokens = { ...parent.tokens.value }
    for (const [name, value] of Object.entries(props.tokens)) {
      if (/^--sh-[\w-]+$/.test(name) && value != null) result[name as keyof ShTokens] = value
    }
    return result
  })
  const messages = computed(() => ({
    ...(locale.value === 'en-US' ? en : zh),
    ...overrides.value
  }))
  const config = { locale, theme, tokens, overrides, messages }
  provide(key, config)
  return config
}
