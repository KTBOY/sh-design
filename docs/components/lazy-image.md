---
description: Vue3 图片懒加载组件 ShLazyImage：骨架屏占位、视口懒加载、加载失败兜底、全屏图片预览（缩放/旋转/拖拽/多图切换）、loader 接口取图与轮询刷新，适用于列表、卡片、头像墙。
---

# LazyImage 懒加载图片

带骨架屏占位、原生懒加载、加载淡入、**加载失败兜底**与**全屏图片预览**的图片组件。失败时默认展示“兜底插图 + 文案”，开启 `preview` 后悬浮显示预览遮罩、点击打开全屏查看器（缩放 / 旋转 / 拖拽 / 多图切换），也可通过插槽完全自定义，适用于列表、卡片、头像墙等业务场景。

<script setup>
import { ref } from 'vue'
import { withBase } from 'vitepress'

const v = ref(0)
const refresh = () => (v.value += 1)
const seeds = ['forest', 'ocean', 'city', 'desert']
const simulateEmpty = ref(false)
const keepPrevious = ref(true)
const loaderMessage = ref('等待加载')
const loadPoster = async () => withBase('/tool-city-poster.webp')
const loadEmpty = async () => ''
</script>

<div style="margin: 20px 0 8px;">
  <a
    :href="withBase('/mini/sk-image-waterfall')"
    style="display: inline-flex; align-items: center; gap: 6px; padding: 8px 16px; border-radius: 8px; background: linear-gradient(120deg, #2563eb, #3b82f6); color: #fff; font-size: 13px; font-weight: 600; line-height: 1; text-decoration: none; box-shadow: 0 6px 18px -8px rgba(37, 99, 235, 0.6);"
  >
    <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path fill="currentColor" d="M12 2a10 10 0 1 0 10 10A10 10 0 0 0 12 2Zm4.28 7.53-4.95 6.6a1 1 0 0 1-1.5.11l-2.83-2.83a1 1 0 1 1 1.42-1.42l2 2 4.26-5.68a1 1 0 1 1 1.6 1.22Z"/></svg>
    <span>小程序版 ImageWaterfall →</span>
  </a>
</div>

## 基础用法

组件默认填满父容器，尺寸由父级控制。加载中显示**骨架屏**，加载完成后**淡入**。点击「刷新」会改变图片地址触发重新加载，可直观看到「骨架屏 → 淡入」的过程。

<div class="sh-demo" style="flex-direction: column; align-items: stretch; gap: 16px;">
  <div>
    <button
      style="padding: 6px 14px; border: none; border-radius: 6px; background: var(--vp-c-brand-1); color: #fff; font-size: 13px; cursor: pointer;"
      @click="refresh"
    >刷新</button>
  </div>
  <div style="display: flex; gap: 12px; flex-wrap: wrap;">
    <div
      v-for="s in seeds"
      :key="s"
      style="width: 150px; height: 110px; border-radius: 8px; overflow: hidden;"
    >
      <ShLazyImage :src="'https://picsum.photos/seed/' + s + '/300/220?v=' + v" :alt="s" />
    </div>
  </div>
</div>

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { ShLazyImage } from 'sh-design'

const v = ref(0)
const seeds = ['forest', 'ocean', 'city', 'desert']
</script>

<template>
  <button @click="v++">刷新</button>
  <div v-for="s in seeds" :key="s" style="width: 150px; height: 110px">
    <ShLazyImage :src="`https://picsum.photos/seed/${s}/300/220?v=${v}`" />
  </div>
</template>
```

## 服务端渲染与首屏图片

直接传入非空 `src` 时，服务端 HTML 会包含带真实地址和 `alt` 的 `<img>`。首屏主图可用 `:lazy="false"` 让浏览器立即请求，其他图片默认使用原生 `loading="lazy"`。请在服务端和客户端提供相同的初始地址和加载策略，并为图片预留尺寸。

<div class="sh-demo">
  <ShLazyImage
    :src="withBase('/tool-city-poster.webp')"
    alt="工具城市全景"
    :lazy="false"
    width="min(100%, 320px)"
    :height="180"
    :radius="8"
  />
</div>

```vue
<template>
  <ShLazyImage src="/cover.webp" alt="城市全景" :lazy="false" width="100%" :height="180" />
</template>
```

初始 HTML 保留加载占位。客户端接管时，如果图片已经加载完成或失败，组件会更新显示状态，并为这次请求触发一次 `load` 或 `error`。使用 `lazy="observer"` 或传入 `loader` 时，服务端只输出占位内容，实际取图留到客户端执行。

## 填充方式

通过 `fit` 设置图片填充方式，与 CSS `object-fit` 一致：`fill` / `contain` / `cover` / `none` / `scale-down`。

<div class="sh-demo">
  <div style="width: 140px; height: 140px; border: 1px dashed var(--vp-c-divider)">
    <ShLazyImage src="https://picsum.photos/seed/fit/300/200" fit="contain" />
  </div>
  <div style="width: 140px; height: 140px; border: 1px dashed var(--vp-c-divider)">
    <ShLazyImage src="https://picsum.photos/seed/fit/300/200" fit="cover" />
  </div>
</div>

```vue
<template>
  <ShLazyImage src="..." fit="contain" />
  <ShLazyImage src="..." fit="cover" />
</template>
```

## 圆角

通过 `radius` 设置圆角（数字按 px 处理）。

<div class="sh-demo">
  <div style="width: 150px; height: 150px">
    <ShLazyImage src="https://picsum.photos/seed/radius/300/300" :radius="16" />
  </div>
</div>

```vue
<template>
  <ShLazyImage src="..." :radius="16" />
</template>
```

## 图片预览

开启 `preview`（默认关闭）后，图片加载完成即可点击或轻触图片打开全屏查看器。鼠标悬停或用 Tab 键聚焦时，图片会显示预览遮罩。为每张图片填写有意义的 `alt`，读屏用户就能区分不同的预览入口。

<div class="sh-demo">
  <div style="width: 220px; height: 150px">
    <ShLazyImage :src="withBase('/tool-city-poster.webp')" alt="工具城市全景" preview />
  </div>
</div>

```vue
<template>
  <ShLazyImage src="/cover.webp" alt="工具城市全景" preview />
</template>
```

按 Tab 聚焦上方图片，用 Enter 或空格打开查看器。焦点会先移入预览对话框，按 Tab 可从关闭按钮开始浏览可用控件，Shift + Tab 反向移动。关闭后，如果触发预览的入口仍在页面中，焦点会回到入口。

- **缩放**：滚轮 / 工具栏「+ / −」/ ↑ ↓ 键，乘法步进（`preview-zoom-rate`，默认 `1.2`），范围 `preview-min-scale` ~ `preview-max-scale`（默认 `0.2` ~ `7`）
- **拖拽**：用鼠标按住图片拖动，或用手指在图片上平移（缩放或旋转后同样可拖）
- **旋转**：工具栏左右旋转按钮（每次 90°）
- **1:1 / 适应窗口**：使用工具栏或在对话框刚打开时按空格键。焦点移入按钮后，空格会激活当前按钮
- **关闭**：右上角 × / `ESC`（`preview-close-on-press-escape`）/ 点击遮罩（`preview-hide-on-click-modal`）

### 多图切换

传入 `preview-src-list` 后，查看器内可左右切换整组图片（按钮 / ← → 键，循环切换），顶部显示页码，`preview-initial-index` 指定初始位置。

<div class="sh-demo">
  <div style="width: 220px; height: 150px">
    <ShLazyImage
      src="https://picsum.photos/seed/album-1/440/300"
      preview
      :preview-src-list="[
        'https://picsum.photos/seed/album-1/1200/800',
        'https://picsum.photos/seed/album-2/1200/800',
        'https://picsum.photos/seed/album-3/1200/800',
        'https://picsum.photos/seed/album-4/1200/800'
      ]"
      :preview-initial-index="1"
      @switch="({ index }) => console.log('switch', index)"
      @close="({ index }) => console.log('close', index)"
    />
  </div>
</div>

```vue
<template>
  <ShLazyImage
    src="/cover.png"
    preview
    :preview-src-list="['/cover.png', '/detail-1.png', '/detail-2.png']"
    :preview-initial-index="1"
    @switch="({ index, url }) => console.log('switch', index, url)"
    @close="({ index, url }) => console.log('close', index, url)"
  />
</template>
```

> 提示：`preview-src-list` 为空时默认预览当前图（单图模式）。`switch` / `close` 事件载荷为 `{ index, url }`。层级可通过 CSS 变量 `--sh-image-viewer-z-index`（默认 `2000`）调整。

### 自定义预览遮罩

通过 `#preview-mask` 插槽自定义悬浮遮罩内容。外层已提供按钮语义和键盘操作，插槽中建议只放图标和文字，避免嵌套按钮或链接。

<div class="sh-demo">
  <div style="width: 220px; height: 150px">
    <ShLazyImage src="https://picsum.photos/seed/mask/440/300" preview>
      <template #preview-mask>
        <span style="color: #fff; font-size: 13px;">点击查看大图</span>
      </template>
    </ShLazyImage>
  </div>
</div>

```vue
<template>
  <ShLazyImage src="..." preview>
    <template #preview-mask>
      <span class="my-mask-text">点击查看大图</span>
    </template>
  </ShLazyImage>
</template>
```

## 加载失败兜底

当图片加载失败时，默认展示内置的**兜底插图 + 文案**（文案可通过 `error-text` 自定义）。

<div class="sh-demo">
  <div style="width: 220px; height: 150px">
    <ShLazyImage src="https://example.com/does-not-exist.png" error-text="图片走丢了" />
  </div>
</div>

```vue
<template>
  <ShLazyImage src="/broken.png" error-text="图片走丢了" />
</template>
```

`error-text` 传空值（`:error-text="false"`、`:error-text="null"` 或 `error-text=""`）时**不渲染文案节点**，仅展示兜底图，文案不再多占一处位置；传 `true` 使用默认文案。

<div class="sh-demo">
  <div style="width: 220px; height: 150px">
    <ShLazyImage src="https://example.com/does-not-exist.png" :error-text="false" />
  </div>
</div>

```vue
<template>
  <ShLazyImage src="/broken.png" :error-text="false" />
</template>
```

## 自定义失败内容

通过 `#error` 插槽完全自定义兜底内容，插槽提供 `src`（兜底图地址）与 `text`（兜底文案）作用域参数。

<div class="sh-demo">
  <div style="width: 240px; height: 160px">
    <ShLazyImage src="https://example.com/does-not-exist.png">
      <template #error="{ src }">
        <div style="display:flex;flex-direction:column;align-items:center;gap:8px;color:var(--vp-c-text-2)">
          <img :src="src" style="width:54px;height:54px;object-fit:contain" />
          <span>加载失败，请稍后重试</span>
        </div>
      </template>
    </ShLazyImage>
  </div>
</div>

```vue
<template>
  <ShLazyImage src="/broken.png">
    <template #error="{ src, text }">
      <div class="my-fallback">
        <img :src="src" />
        <span>{{ text }}，请稍后重试</span>
      </div>
    </template>
  </ShLazyImage>
</template>
```

## 进阶用法：接口取图 / 轮询 / 视口懒加载

对接**鉴权图片接口**（返回 Blob）、需要**近实时轮询**或**长列表视口懒加载**时，用 `loader` + `lazy="observer"` + `poll-interval`。`loader` 返回 `Blob` 时组件会自动 `createObjectURL` 并在切换/卸载时回收，无需手动管理内存。

```vue
<script setup lang="ts">
import { ShLazyImage } from 'sh-design'
import { screenshot } from '@/api/screenshot'

const props = defineProps<{ classroomCode: string }>()
</script>

<template>
  <ShLazyImage
    :loader="() => screenshot({ classroomCode: props.classroomCode })"
    lazy="observer"
    :poll-interval="300000"
    keep-previous-on-reload
    placeholder-src="/loading.png"
    @load="({ url }) => console.log('loaded', url)"
    @error="({ error }) => console.warn(error)"
  />
</template>
```

- `keep-previous-on-reload`：轮询刷新时保留上一张图、失败也不闪断。
- `lazy="observer"`：进入视口（含 `root-margin` 预加载）才开始加载，适合长列表 / 大屏。
- 等待首次加载或按视口轮询时，修改 `root-margin` 会重新观察。切换为 `:lazy="false"` 会立即开始首次加载，切换为 `:lazy="true"` 则交给浏览器原生懒加载。仅切换策略不会重新请求已加载的图片。
- 运行中将 `poll-interval` 改为 `0` 可停止后续轮询。已发出的请求仍可能在后台完成，组件卸载后会丢弃结果。
- 在支持 IntersectionObserver 的环境中，`lazy="observer"` 配合轮询会在图片离开预加载范围后暂停计时，重新进入时按间隔继续。需要持续后台轮询时可使用普通加载模式。
- 建议为每个业务资源使用稳定的 `loader`，例如 `:loader="loadPhoto" :key="photoId"`。若在 `load` 或 `error` 回调中切换资源，使用业务 ID 作为 key，可避免同一轮更新中的内联函数重建与真实切换混淆。

### 加载器返回空地址

`loader` 返回空字符串或全空白字符串时，本次请求触发一次 `error`。已有图片且开启 `keep-previous-on-reload` 时继续显示原图，否则显示失败占位。后续轮询仍会按时执行。

等图片加载后点击「模拟空地址」，再点击「恢复图片」。取消勾选「保留上一张图」后重复操作，可对比两种失败状态。

<div class="sh-demo" style="flex-direction: column; align-items: flex-start; gap: 12px;">
  <ShLazyImage
    :loader="simulateEmpty ? loadEmpty : loadPoster"
    :keep-previous-on-reload="keepPrevious"
    alt="工具城市"
    width="min(100%, 240px)"
    :height="135"
    :radius="8"
    @load="loaderMessage = '加载成功'"
    @error="loaderMessage = '加载失败，地址为空'"
  />
  <label><input v-model="keepPrevious" type="checkbox" /> 保留上一张图</label>
  <button
    type="button"
    style="padding: 6px 14px; border-radius: 6px; background: var(--vp-c-brand-1); color: var(--vp-c-white);"
    @click="simulateEmpty = !simulateEmpty"
  >{{ simulateEmpty ? '恢复图片' : '模拟空地址' }}</button>
  <span role="status">{{ loaderMessage }}</span>
</div>

## API

### Props

| 属性 | 说明 | 类型 | 默认值 |
| --- | --- | --- | --- |
| `src` | 图片地址（URL 模式；提供 `loader` 时忽略） | `string` | `''` |
| `loader` | 自定义加载器，返回 URL 或 Blob（对接鉴权接口）；Blob 自动创建/回收 objectURL | `() => Promise<string \| Blob>` | `undefined` |
| `alt` | 无障碍描述 | `string` | `''` |
| `fit` | 填充方式（CSS object-fit） | `'fill' \| 'contain' \| 'cover' \| 'none' \| 'scale-down'` | `'cover'` |
| `lazy` | 懒加载策略：`true` 原生懒加载 / `'observer'` 视口懒加载 / `false` 立即 | `boolean \| 'observer'` | `true` |
| `root-margin` | 视口懒加载预加载边距（`lazy="observer"` 时） | `string` | `'200px'` |
| `poll-interval` | 轮询刷新间隔（毫秒，loader 模式）；`0` 关闭 | `number` | `0` |
| `keep-previous-on-reload` | 刷新/轮询时保留上一张图，不闪占位 | `boolean` | `false` |
| `skeleton` | 是否显示内置骨架屏 | `boolean` | `true` |
| `placeholder-src` | 加载中占位图（优先级高于骨架屏） | `string` | `''` |
| `radius` | 圆角（数字按 px） | `string \| number` | `0` |
| `width` | 容器宽度（数字按 px；默认撑满） | `string \| number` | `''` |
| `height` | 容器高度（数字按 px；默认撑满） | `string \| number` | `''` |
| `error-text` | 加载失败文案；传 `false` / `null` / `''` 时不渲染文案节点（仅兜底图），传 `true` 用默认文案 | `string \| boolean \| null` | `'加载失败'` |
| `error-src` | 加载失败兜底图（默认内置图） | `string` | `''` |
| `show-error-image` | 失败时是否展示兜底图 | `boolean` | `true` |
| `preview` | 是否开启全屏预览，支持点击、轻触、Enter 或空格打开 | `boolean` | `false` |
| `preview-src-list` | 预览图列表（多张可在查看器内切换）；为空时预览当前图 | `string[]` | `[]` |
| `preview-initial-index` | 预览初始索引（`preview-src-list`） | `number` | `0` |
| `preview-zoom-rate` | 查看器缩放步进倍率（乘法） | `number` | `1.2` |
| `preview-min-scale` | 查看器最小缩放倍数 | `number` | `0.2` |
| `preview-max-scale` | 查看器最大缩放倍数 | `number` | `7` |
| `preview-close-on-press-escape` | 是否响应 `ESC` 关闭查看器 | `boolean` | `true` |
| `preview-hide-on-click-modal` | 点击遮罩是否关闭查看器 | `boolean` | `true` |

### Events

| 事件名 | 说明 | 回调参数 |
| --- | --- | --- |
| `load` | 加载成功 | `({ url: string })` |
| `error` | 加载失败 | `({ error?: Error })` |
| `switch` | 预览查看器内切换图片 | `({ index: number; url: string })` |
| `close` | 预览查看器关闭 | `({ index: number; url: string })` |

### Slots

| 插槽名 | 说明 | 作用域参数 |
| --- | --- | --- |
| `placeholder` | 自定义加载占位（默认骨架屏 / `placeholder-src`） | - |
| `error` | 自定义加载失败内容 | `{ src: string; text: string }` |
| `preview-mask` | 自定义悬浮预览遮罩内容（默认眼睛图标 + 「预览」） | - |
| `default` | 叠加在图片上的内容（遮罩等） | - |
