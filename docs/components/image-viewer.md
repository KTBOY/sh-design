---
description: Vue 3 受控全屏图片预览器 ShImageViewer。使用 v-model 从缩略图或按钮打开图库，支持多图切换、缩放、旋转和键盘操作。
---

# ImageViewer 图片预览器

用 `v-model` 控制全屏预览，从工具栏、缩略图或列表中的任意一项打开同一个图库。如果只需要点击一张图片放大，可直接使用 [ShLazyImage 的内置预览](/components/lazy-image)。

## 图库示例

点击任意缩略图打开预览，用左右方向键切换图片。关闭后，**查看大图** 会从上次停留的位置继续。

<script setup>
import { ref } from 'vue'
import { withBase } from 'vitepress'

const sheets = [
  { title: '日间封面', alt: '浅色封面上的日班与夜班接单界面对照', file: 'day/cover' },
  { title: '夜间封面', alt: '深色封面上的日班与夜班接单界面对照', file: 'night/cover' },
  { title: '日间规范', alt: '日间界面的颜色、字号、按钮和地图路线', file: 'day/system' },
  { title: '夜间规范', alt: '夜间界面的颜色、字号、按钮和地图路线', file: 'night/system' }
]
const urls = sheets.map(({ file }) => withBase('/design/driver/' + file + '.webp'))
const visible = ref(false)
const start = ref(0)
const current = ref(0)

function openAt(index) {
  start.value = index
  current.value = index
  visible.value = true
}

function remember({ index }) {
  current.value = index
}
</script>

<ShConfigProvider :tokens="{ '--sh-image-viewer-mask': 'rgba(8, 10, 12, .94)' }">
  <div class="sh-viewer-demo">
    <div class="sh-viewer-demo__header">
      <div>
        <div class="sh-viewer-demo__position" role="status">{{ String(current + 1).padStart(2, '0') }} / {{ String(sheets.length).padStart(2, '0') }}</div>
        <strong>司机端界面设计</strong>
      </div>
      <button type="button" class="sh-viewer-demo__open" aria-haspopup="dialog" @click="openAt(current)">
        <svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M3 8V3h5m4 0h5v5m0 4v5h-5m-4 0H3v-5"/></svg>
        查看大图
      </button>
    </div>
    <div class="sh-viewer-demo__grid">
      <div v-for="(sheet, index) in sheets" :key="sheet.file" class="sh-viewer-demo__tile">
        <div class="sh-viewer-demo__frame">
          <ShLazyImage :src="urls[index]" :alt="sheet.alt" :radius="6" />
        </div>
        <button type="button" class="sh-viewer-demo__thumb" aria-haspopup="dialog" :aria-label="'预览' + sheet.title" :aria-current="current === index ? 'true' : undefined" @click="openAt(index)">
          {{ sheet.title }}
        </button>
      </div>
    </div>
  </div>
  <ShImageViewer
    v-model="visible"
    :url-list="urls"
    :initial-index="start"
    :alt="sheets[current].alt"
    @switch="remember"
    @close="remember"
  />
</ShConfigProvider>

<style>
.sh-viewer-demo { --sh-viewer-demo-accent: #d7ff3e; margin: 20px 0; padding: clamp(15px, 3vw, 24px); border-radius: 14px; background: #1c1e20; color: #f6f6f4; }
.sh-viewer-demo__header { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 12px; margin-bottom: 20px; }
.sh-viewer-demo__position { color: var(--sh-viewer-demo-accent); font: 500 12px/1.5 var(--vp-font-family-mono); letter-spacing: .08em; }
.sh-viewer-demo__header strong { display: block; margin-top: 3px; font-size: 17px; line-height: 1.4; }
.sh-viewer-demo__open { display: inline-flex; align-items: center; gap: 7px; padding: 10px 14px; border-radius: 24px; color: #171910; background: var(--sh-viewer-demo-accent); font-size: 13px; font-weight: 600; line-height: 20px; }
.sh-viewer-demo__open:hover { background: #e6ff8b; }
.sh-viewer-demo__open:focus-visible { outline: 2px solid white; outline-offset: 3px; }
.sh-viewer-demo__grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 16px 12px; }
.sh-viewer-demo__tile { position: relative; min-width: 0; }
.sh-viewer-demo__frame { aspect-ratio: 3 / 4; }
.sh-viewer-demo__thumb { display: block; width: 100%; padding-top: 9px; font-size: 13px; line-height: 20px; color: #c6c9cc; text-align: left; }
.sh-viewer-demo__thumb::after { content: ''; position: absolute; inset: 0; border-radius: 6px; }
.sh-viewer-demo__thumb:is(:hover, [aria-current="true"]) { color: var(--sh-viewer-demo-accent); }
.sh-viewer-demo__thumb[aria-current="true"]::before { content: ''; display: inline-block; width: 6px; height: 6px; margin-right: 6px; border-radius: 50%; background: currentColor; vertical-align: 2px; }
.sh-viewer-demo__thumb:focus-visible { outline: none; }
.sh-viewer-demo__thumb:focus-visible::after { outline: 2px solid var(--sh-viewer-demo-accent); outline-offset: 3px; }
@media (max-width: 620px) {
  .sh-viewer-demo__grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
</style>

这个例子用 [ShLazyImage](/components/lazy-image) 加载缩略图，用 [ShConfigProvider](/components/config-provider) 单独调整图库的遮罩颜色。所有入口共用一个 `ShImageViewer`，缩略图无需再开启 `preview`。

## 从按钮打开

下面的例子按需引入预览器。将 `urls` 换成项目中的图片地址即可。使用全量注册时，保留全量样式即可省略组件和独立样式的导入。

```vue
<script setup lang="ts">
import { ref } from 'vue'
import ShImageViewer, { type ImageViewerPayload } from 'sh-design/image-viewer'
import 'sh-design/image-viewer/style.css'

const urls = ['/photos/day.webp', '/photos/night.webp']
const visible = ref(false)
const start = ref(0)
const current = ref(0)

function openAt(index: number) {
  start.value = index
  current.value = index
  visible.value = true
}

function remember({ index }: ImageViewerPayload) {
  current.value = index
}
</script>

<template>
  <button type="button" aria-haspopup="dialog" @click="openAt(current)">
    查看第 {{ current + 1 }} 张
  </button>
  <ShImageViewer
    v-model="visible"
    :url-list="urls"
    :initial-index="start"
    :alt="current === 0 ? '白班接单界面' : '夜班接单界面'"
    @switch="remember"
    @close="remember"
  />
</template>
```

搭配 [ShWaterfall](/components/waterfall) 时，可再导入列表组件和对应样式，把上面的按钮替换成下面的列表。这里缩略图和预览图使用同一组地址，`item-click` 给出的下标可直接传给 `openAt`。

```vue
<ShWaterfall
  :items="urls"
  scroller="window"
  finished
  @item-click="({ index }) => openAt(index)"
/>
```

## 交互

| 操作 | 方法 |
| --- | --- |
| 切换图片 | 点击上一张、下一张或按 ← / →，首尾循环。 |
| 缩放和平移 | 使用滚轮、缩放按钮或 ↑ / ↓。按住图片拖动，触屏可单指拖动。 |
| 旋转 | 点击工具栏中的旋转按钮，每次向左或向右旋转 90°。 |
| 查看原始尺寸 | 点击尺寸切换按钮，或在焦点位于弹层背景时按空格。按钮获得焦点时，空格激活该按钮。 |
| 移动焦点 | Tab 和 Shift + Tab 在弹层控件之间循环。关闭后焦点返回仍在页面上的触发元素。 |
| 关闭 | 点击关闭按钮。默认也可按 Esc 或点击遮罩。 |

## API

### Props

| 参数 | 类型 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `model-value` / `v-model` | `boolean` | `false` | 由父组件控制是否打开。 |
| `url-list` | `string[]` | 必传 | 按显示顺序传入图片地址。空数组不会打开弹层。 |
| `initial-index` | `number` | `0` | 打开时的起始下标，从 0 开始。 |
| `zoom-rate` | `number` | `1.2` | 每次按钮缩放的倍率。 |
| `min-scale` | `number` | `0.2` | 最小缩放比例。 |
| `max-scale` | `number` | `7` | 最大缩放比例。 |
| `close-on-press-escape` | `boolean` | `true` | 允许用 Esc 关闭。 |
| `hide-on-click-modal` | `boolean` | `true` | 允许点击遮罩关闭。 |
| `alt` | `string` | `''` | 当前图片的替代文本。多图时可随 `switch` 更新。 |

### 事件

| 事件 | 参数 | 触发时机 |
| --- | --- | --- |
| `update:modelValue` | `false` | 用户关闭预览时请求父组件更新绑定值。 |
| `switch` | `{ index, url }` | 用户切换到另一张图片。 |
| `close` | `{ index, url }` | 用户关闭预览，提供关闭时的图片信息。父组件直接将绑定值设为 `false` 不会触发此事件。 |

如需手动绑定 `:model-value`，请同时处理 `@update:model-value`。父组件保留 `true` 时，弹层仍会打开。

### 导入与类型

根入口提供具名导出 `ShImageViewer`，子路径 `sh-design/image-viewer` 支持默认导入和具名导入。两者均导出 `ImageViewerPublicProps`、`ImageViewerInstance` 和 `ImageViewerPayload`。其中 `ImageViewerPayload` 包含从 0 开始的 `index: number` 和当前图片的 `url: string`。

### 服务端渲染

预览弹层在客户端挂载后才会显示，即使初始绑定值为 `true`，服务端也不会输出弹层。需要在首屏 HTML 中展示缩略图时，请使用 [ShLazyImage](/components/lazy-image)。
