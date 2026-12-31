# 快速上手

## 全量注册

在入口文件中通过 `app.use()` 注册整个组件库：

```ts
// main.ts
import { createApp } from 'vue'
import ShDesign from 'sh-design'
import 'sh-design/dist/style.css'
import App from './App.vue'

createApp(App).use(ShDesign).mount('#app')
```

注册后即可在任意模板中直接使用组件：

```vue
<template>
  <ShLazyImage src="https://picsum.photos/400/300" style="width: 200px; height: 140px" />
</template>
```

## 按需引入

如果只想使用个别组件，可直接从包中导入：

```vue
<script setup lang="ts">
import { ShLazyImage } from 'sh-design'
import 'sh-design/dist/style.css'
</script>

<template>
  <ShLazyImage src="https://picsum.photos/400/300" style="width: 200px; height: 140px" />
</template>
```

## 可选的组件子路径

已使用根入口和全量样式的项目可保留原写法。只需要一个组件时，可分别导入组件和对应样式。

```ts
import ShWaterfall from 'sh-design/waterfall'
import 'sh-design/waterfall/style.css'
```

| 组件 | 模块 | 样式 |
| --- | --- | --- |
| ShLazyImage | `sh-design/lazy-image` | `sh-design/lazy-image/style.css` |
| ShImageViewer | `sh-design/image-viewer` | `sh-design/image-viewer/style.css` |
| ShSeamlessScroll | `sh-design/seamless-scroll` | `sh-design/seamless-scroll/style.css` |
| ShSkeleton 和 vSkeleton | `sh-design/skeleton` | `sh-design/skeleton/style.css` |
| ShWaterfall | `sh-design/waterfall` | `sh-design/waterfall/style.css` |
| ShConfigProvider | `sh-design/config-provider` | `sh-design/config-provider/style.css` |

每个模块支持默认导入和同名导入。指令用 `import { vSkeleton } from 'sh-design/skeleton'`。瀑布流样式包含默认懒图和预览样式。使用多个组件时可统一引入一次 `sh-design/style.css`，避免重复加载公共样式。主题覆盖放在组件样式之后。

## 从图片或业务按钮打开预览

单张图片可直接使用 [ShLazyImage](/components/lazy-image) 的 `preview` 属性。要从表格操作栏、附件按钮等入口打开多张图片，可通过 `v-model` 控制 [ShImageViewer](/components/image-viewer)。下面的图片地址请替换为自己的资源。

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { ShImageViewer } from 'sh-design/image-viewer'
import 'sh-design/image-viewer/style.css'

const visible = ref(false)
const urls = ['/photos/front.webp', '/photos/back.webp']
</script>

<template>
  <button type="button" aria-haspopup="dialog" @click="visible = true">查看附件</button>
  <ShImageViewer v-model="visible" :url-list="urls" alt="产品附件" />
</template>
```

[图库示例](/components/image-viewer#图库示例)演示多个缩略图共用一个预览器，以及如何记住用户上次查看的位置。

## 按区域配置主题和语言

全量注册后可直接使用 [ShConfigProvider](/components/config-provider)。不传配置时，组件保留原有配色和中文文案。下面的例子只让包裹的列表使用深色主题和英文文案。

```vue
<template>
  <ShConfigProvider theme="dark" locale="en-US">
    <div style="background: var(--sh-color-bg)">
      <ShWaterfall :items="[]" finished scroller="window" />
    </div>
  </ShConfigProvider>
</template>
```

使用子路径时，配置提供者和内部组件都需要导入各自的样式。详见[嵌套配置和预览弹层示例](/components/config-provider#嵌套配置)。

## 复用组件输入类型

业务配置可使用 `LazyImagePublicProps`、`ImageViewerPublicProps`、`WaterfallPublicProps`、`SeamlessScrollPublicProps`、`SkeletonPublicProps`、`ConfigProviderPublicProps`。这些类型允许省略组件有默认值的参数。原有 `LazyImageProps` 等类型继续表示 Vue 处理过默认值的完整属性。

```ts
import type { LazyImagePublicProps } from 'sh-design/lazy-image'
import type { ImageViewerPublicProps, WaterfallPublicProps } from 'sh-design'

const cover: LazyImagePublicProps = { src: '/cover.jpg' }
const gallery: ImageViewerPublicProps = { urlList: ['/cover.jpg', '/detail.jpg'] }
const grid: WaterfallPublicProps = { layout: 'grid', cols: 3 }
```
