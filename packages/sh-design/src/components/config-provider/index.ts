import { defineComponent, h, type PropType } from 'vue'
import { provideShConfig } from '../../config'
import type { ShLocale, ShMessages, ShTheme, ShTokens } from '../../config'
import { withInstall } from '../../utils/install'

const ConfigProvider = /* @__PURE__ */ defineComponent({
  name: 'ShConfigProvider',
  props: {
    locale: { type: String as PropType<ShLocale>, default: undefined },
    theme: { type: String as PropType<ShTheme>, default: undefined },
    messages: { type: Object as PropType<Partial<ShMessages>>, default: undefined },
    tokens: { type: Object as PropType<ShTokens>, default: undefined }
  },
  setup(props, { slots }) {
    const { theme, tokens } = provideShConfig(props)
    return () =>
      h(
        'div',
        { class: 'sh-config-provider', 'data-sh-theme': theme.value, style: tokens.value },
        slots.default?.()
      )
  }
})

export const ShConfigProvider = /* @__PURE__ */ withInstall(ConfigProvider)
export default ShConfigProvider
export type {
  ConfigProviderPublicProps,
  ShLocale,
  ShMessages,
  ShTheme,
  ShTokens
} from '../../config'
