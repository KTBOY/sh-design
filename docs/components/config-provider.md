---
description: 在 Vue 3 中使用 ShConfigProvider 为不同区域切换明暗主题和中英文文案，覆盖 CSS 变量，并让图片预览弹层沿用局部配置。
---

# ConfigProvider 配置提供者

`ShConfigProvider` 为后代组件提供主题、语言、文案和 CSS 变量。把它放在应用根部可统一配置整个应用，也可以只包裹某个相册或面板。不使用它时，组件沿用原来的配色和中文文案。

## 嵌套配置

先切换到 **深色** 和 **English**，再点 **自定义内层**。两张卡片都继承外层的主题和语言，只有内层的强调色、空状态和预览提示会变化。点击图片还能对比全屏预览的遮罩颜色。清除内层覆盖后，内层会重新跟随外层。

<script setup>
import { computed, ref } from 'vue'
import { withBase } from 'vitepress'

const cover = withBase('/tool-city-poster.webp')
const theme = ref()
const locale = ref('zh-CN')
const custom = ref(false)
const messages = computed(() => {
  if (!custom.value) return undefined
  return locale.value === 'en-US'
    ? { empty: 'No comments yet', preview: 'Open cover' }
    : { empty: '还没有评论', preview: '查看封面' }
})
const tokens = computed(() => custom.value ? {
  '--sh-color-primary': theme.value === 'dark' ? '#2dd4bf' : '#0f766e',
  '--sh-image-viewer-mask': 'rgba(5, 49, 46, 0.95)',
  '--sh-image-viewer-color': '#ccfbf1'
} : undefined)

function resetConfig() {
  theme.value = undefined
  locale.value = 'zh-CN'
  custom.value = false
}
</script>

<div class="sh-demo sh-config-doc">
  <div class="sh-config-doc__controls">
    <div role="group" aria-label="主题">
      <button type="button" :aria-pressed="theme === 'light'" @click="theme = 'light'">浅色</button>
      <button type="button" :aria-pressed="theme === 'dark'" @click="theme = 'dark'">深色</button>
    </div>
    <div role="group" aria-label="组件语言">
      <button type="button" :aria-pressed="locale === 'zh-CN'" @click="locale = 'zh-CN'">中文</button>
      <button type="button" :aria-pressed="locale === 'en-US'" @click="locale = 'en-US'">English</button>
    </div>
    <button type="button" @click="custom = !custom">{{ custom ? '清除内层覆盖' : '自定义内层' }}</button>
    <button type="button" @click="resetConfig">恢复默认</button>
  </div>
  <ShConfigProvider :theme="theme" :locale="locale">
    <div class="sh-config-doc__cards">
      <div class="sh-config-doc__card">
        <div class="sh-config-doc__label">外层 · 相册评论</div>
        <div class="sh-config-doc__cover">
          <ShLazyImage :src="cover" preview alt="工具城市全景" />
        </div>
        <ShWaterfall :items="[]" finished scroller="window" />
      </div>
      <ShConfigProvider :messages="messages" :tokens="tokens">
        <div class="sh-config-doc__card">
          <div class="sh-config-doc__label">内层 · 相册评论</div>
          <div class="sh-config-doc__cover">
            <ShLazyImage :src="cover" preview alt="工具城市全景" />
          </div>
          <ShWaterfall :items="[]" finished scroller="window" />
        </div>
      </ShConfigProvider>
    </div>
  </ShConfigProvider>
</div>

<style>
.sh-config-doc.sh-demo { display: grid; grid-template-columns: minmax(0, 1fr); gap: 16px; padding: 16px; }
.sh-config-doc__controls, .sh-config-doc__controls [role="group"] { display: flex; flex-wrap: wrap; gap: 6px; }
.sh-config-doc__controls { gap: 10px 16px; }
.sh-config-doc__controls button { padding: 5px 10px; border: 1px solid var(--vp-c-divider); border-radius: 6px; background: var(--vp-c-bg); color: var(--vp-c-text-1); font-size: 13px; line-height: 22px; }
.sh-config-doc__controls button:is(:hover, [aria-pressed="true"]) { color: var(--vp-c-brand-1); border-color: currentColor; }
.sh-config-doc__controls button:focus-visible { outline: 2px solid var(--vp-c-brand-1); outline-offset: 2px; }
.sh-config-doc__cards { display: grid; gap: 12px; grid-template-columns: repeat(auto-fit, minmax(min(100%, 200px), 1fr)); }
.sh-config-doc__card { min-width: 0; background: var(--sh-color-bg); border: 1px solid var(--sh-color-border); border-radius: 10px; overflow: hidden; }
.sh-config-doc__label { display: flex; align-items: center; gap: 8px; padding: 12px; color: var(--sh-color-text); font-size: 14px; font-weight: 600; }
.sh-config-doc__label::before { content: ''; width: 9px; height: 9px; border-radius: 50%; background: var(--sh-color-primary); }
.sh-config-doc__cover { aspect-ratio: 1425 / 738; }
</style>

## 引入方式

`app.use(ShDesign)` 已注册 `ShConfigProvider`。按需引入时可从 `sh-design` 具名导入，也可使用下面的组件子路径和独立样式。

```vue
<script setup lang="ts">
import ShConfigProvider, { type ConfigProviderPublicProps } from 'sh-design/config-provider'
import 'sh-design/config-provider/style.css'
import ShWaterfall from 'sh-design/waterfall'
import 'sh-design/waterfall/style.css'

const album: ConfigProviderPublicProps = {
  messages: { empty: 'No comments yet' },
  tokens: { '--sh-color-primary': '#2dd4bf' }
}
</script>

<template>
  <ShConfigProvider locale="en-US" theme="dark">
    <section style="background: var(--sh-color-bg)">
      <ShWaterfall :items="[]" finished scroller="window" />
      <ShConfigProvider v-bind="album">
        <ShWaterfall :items="[]" finished scroller="window" />
      </ShConfigProvider>
    </section>
  </ShConfigProvider>
</template>
```

内层只覆盖指定字段。移除内层的 `messages.empty` 后，列表会使用外层的空状态文案。直接给列表传入 `empty-text` 时，以该组件的参数为准。同样，`ShLazyImage` 的 `error-text` 优先于 `messages.imageError`。

## API

### Props

| 属性 | 类型 | 作用 |
| --- | --- | --- |
| `locale` | `ShLocale` | `'zh-CN'` 或 `'en-US'`。未设置时继承外层，默认中文。 |
| `theme` | `ShTheme` | `'light'` 或 `'dark'`。未设置时继承外层。根层默认不指定主题，系统深色偏好不会自动开启深色主题。 |
| `messages` | `Partial<ShMessages>` | 按字段覆盖内置文案，值为字符串。 |
| `tokens` | `ShTokens` | 按名称覆盖 `--sh-` 开头的 CSS 变量，值为字符串或数字。长度请带单位，如 `'8px'`。 |

根入口和组件子路径均提供 `ConfigProviderPublicProps`、`ShLocale`、`ShTheme`、`ShMessages` 和 `ShTokens` 类型。

### 文案字段

| 使用位置 | 可覆盖的字段 |
| --- | --- |
| 图片加载与预览入口 | `imageError`、`preview` |
| 预览弹层标题与加载失败 | `previewTitle`、`viewerError` |
| 关闭提示与无障碍名称 | `close`、`closePreview` |
| 前后切换与缩放 | `previous`、`next`、`zoomIn`、`zoomOut` |
| 尺寸与旋转 | `original`、`fit`、`toggleSize`、`rotateLeft`、`rotateRight` |
| 快捷键提示 | `wheel`、`space` |
| 瀑布流空状态 | `empty` |

### 默认插槽与样式

默认插槽接收需要共享配置的内容。根节点为 `div.sh-config-provider`，使用 `display: contents`，自身不生成布局盒。需要设置面板背景、边距或尺寸时，请把样式写在插槽内的实际容器上。

全屏预览即使传送到 `body` 也会沿用图片所在区域的配置。可通过 `tokens` 设置 `--sh-image-viewer-mask` 遮罩色、`--sh-image-viewer-color` 控件颜色和 `--sh-image-viewer-z-index` 弹层层级。
