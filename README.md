<div align="center">

<!-- Wordmark: black strokes for light theme, white strokes for dark theme -->

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/public/logo-bark-dark.png" />
  <img src="docs/public/logo-bark.png" alt="sh-design" width="380" />
</picture>

**面向高性能内容展示与业务交互的 Vue 3 组件库**<br/>
<sub>Vue 3 components for image galleries, virtualized feeds and interactive dashboards.</sub>

<p>
  <a href="https://www.npmjs.com/package/sh-design"><img src="https://img.shields.io/npm/v/sh-design.svg?color=2563eb&label=npm" alt="npm version" /></a>
  <a href="https://www.npmjs.com/package/sh-design"><img src="https://img.shields.io/npm/dm/sh-design.svg?color=2563eb" alt="npm downloads" /></a>
  <a href="./LICENSE"><img src="https://img.shields.io/npm/l/sh-design.svg?color=2563eb" alt="license" /></a>
  <a href="https://github.com/KTBOY/sh-design/stargazers"><img src="https://img.shields.io/github/stars/KTBOY/sh-design?color=2563eb" alt="GitHub stars" /></a>
  <a href="https://github.com/KTBOY/sh-design/actions/workflows/deploy-docs.yml"><img src="https://github.com/KTBOY/sh-design/actions/workflows/deploy-docs.yml/badge.svg" alt="Deploy Docs" /></a>
</p>

<p>
  <a href="https://ktboy.github.io/sh-design/"><b>📖 文档</b></a> ·
  <a href="https://ktboy.github.io/sh-design/guide/quickstart"><b>🚀 快速上手</b></a> ·
  <a href="https://ktboy.github.io/sh-design/components/image-viewer"><b>🧩 在线图库示例</b></a> ·
  <a href="https://www.npmjs.com/package/sh-design"><b>📦 npm</b></a>
</p>

<!-- 👉 建议录制一段 20~30s 的演示 GIF（命名 preview.gif 放到 docs/public/），然后取消下一行注释并替换路径，首屏动图对点击→star 转化影响最大 -->

<!-- <img src="https://ktboy.github.io/sh-design/preview.gif" alt="sh-design 演示" width="760" /> -->

</div>

## ✨ sh-design

- 🧩 **按场景组合** — 用懒加载图片、虚拟瀑布流和全屏预览搭建图库，用骨架屏和无缝滚动展示实时看板。
- ⚡ **现代且轻量** — Vue 3 `<script setup>` + Vite 库模式构建，输出 ESM/CJS，支持 Tree-Shaking，只打包你用到的部分。
- 🦾 **TypeScript 优先** — 完整 `.d.ts` 类型声明，Props / Emits / Slots 全程可推导。
- 🎨 **主题与多语言** — 可通过 `ShConfigProvider` 为整个应用或局部区域切换明暗主题、中英文文案和 CSS 变量。
- 🔌 **两种用法** — `app.use(ShDesign)` 全量注册，或按需 `import { ShLazyImage }`。

## 📦 安装

> 环境要求：Vue `>= 3.2`

```bash
npm install sh-design
# 或 pnpm add sh-design / yarn add sh-design
```

## 🚀 快速上手

```ts
// main.ts
import { createApp } from 'vue'
import ShDesign from 'sh-design'
import 'sh-design/dist/style.css'
import App from './App.vue'

createApp(App).use(ShDesign).mount('#app')
```

```vue
<script setup lang="ts">
import { ShLazyImage } from 'sh-design'
import 'sh-design/dist/style.css'
</script>

<template>
  <ShLazyImage src="https://picsum.photos/400/300" style="width: 200px; height: 140px" />
</template>
```

单张图片可直接开启 `<ShLazyImage src="/cover.jpg" preview />`。多个入口共用一个预览弹层时，可从 `sh-design/image-viewer` 导入 `ShImageViewer`，配合 `sh-design/image-viewer/style.css` 和 `v-model` 控制显示。查看[可运行的图库示例](https://ktboy.github.io/sh-design/components/image-viewer)。

## 🧩 组件 Components

| 组件                 | 说明                                                                                                | 文档                                                              |
| -------------------- | --------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| `ShLazyImage`      | 懒加载图片：骨架屏 + 淡入 +**失败兜底** + loader 接口取图 / 视口懒加载 / 轮询刷新             | [查看](https://ktboy.github.io/sh-design/components/lazy-image)      |
| `ShImageViewer`    | 受控全屏图片预览，支持多图切换、缩放、旋转、拖动和键盘操作 | [查看](https://ktboy.github.io/sh-design/components/image-viewer) |
| `ShSeamlessScroll` | 高性能无缝滚动：四向 / 悬停暂停 / 滚轮手动滚 / 步进滚动，每帧零重渲染                               | [查看](https://ktboy.github.io/sh-design/components/seamless-scroll) |
| `ShSkeleton`      | 骨架屏：组件 + `v-skeleton` 指令双用法，微光动画，组合/单形状/插槽自定义，`loading` 切换真实内容，测量式 `.deep` 支持真实文本/图片及分组/尺寸提示    | [查看](https://ktboy.github.io/sh-design/components/skeleton)         |
| `ShWaterfall`      | 高性能虚拟瀑布流：瀑布流/网格双布局 + 虚拟列表 + 触底分页，**零抖动**预留高度，内置懒加载图片 | [查看](https://ktboy.github.io/sh-design/components/waterfall)       |
| `ShConfigProvider` | 可选的主题与语言配置，支持嵌套覆盖，图片预览弹层沿用所属区域的配置 | [查看](https://ktboy.github.io/sh-design/components/config-provider) |

> 组件持续增加中，欢迎 [提 Issue](https://github.com/KTBOY/sh-design/issues) 提需求或 PR。

## 🧑‍💻 本地开发

```bash
pnpm install        # 安装依赖
pnpm play           # 组件调试场
pnpm docs:dev       # 本地预览文档站
pnpm build          # 构建组件库
pnpm docs:build     # 构建文档站
pnpm lint           # 代码检查
```

**新增组件**：参考 `packages/sh-design/src/components/lazy-image/`（组件目录约定）→ 在 `src/components/index.ts` 导出 → 在 `docs/components/` 增加文档页。

## 🤝 贡献

欢迎 Issue / PR！如果这个项目对你有帮助，点个 ⭐ 是最好的支持。

## 📄 License

[MIT](./LICENSE) © shukezlc
