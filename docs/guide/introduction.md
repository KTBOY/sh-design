# 介绍

**sh-design** 是一个面向高性能内容展示与业务交互的 Vue 3 组件库。可以单独引入一张带加载反馈的图片，也可以把分页、虚拟列表和全屏预览组合成图库。

## 按场景选择组件

| 业务场景 | 推荐组件 | 如何使用 |
| --- | --- | --- |
| 相册、商品和资料图片 | [ShLazyImage](/components/lazy-image) | 按可见范围加载图片，显示占位和失败提示。需要从鉴权接口取图时提供自己的 `loader`。 |
| 设计稿审阅、附件预览 | [ShImageViewer](/components/image-viewer) | 用按钮或缩略图打开同一个全屏预览器，支持多图切换、缩放和旋转。 |
| 大量图片或商品卡片 | [ShWaterfall](/components/waterfall) | 选择瀑布流或等高网格，按视口渲染卡片，触底时由业务侧请求下一页。 |
| 页面数据加载中 | [ShSkeleton](/components/skeleton) | 用组件描述占位结构，或用 `v-skeleton` 直接覆盖现有内容。 |
| 公告、看板和动态列表 | [ShSeamlessScroll](/components/seamless-scroll) | 自动循环播放内容，可调方向和速度，支持悬停或聚焦暂停。 |
| 不同业务区的配色与语言 | [ShConfigProvider](/components/config-provider) | 按区域配置明暗主题、中英文文案和 CSS 变量，支持嵌套覆盖。 |

## 组合成图库

单张图片启用 `<ShLazyImage preview />` 即可放大查看。多个入口共用预览时，把图片地址交给独立的 `ShImageViewer`，通过 `v-model` 控制开关。列表较长时，用 `ShWaterfall` 的 `item-click` 事件指定打开的位置。

可以先体验[可运行的图库示例](/components/image-viewer#图库示例)，再查看[快速上手](/guide/quickstart)中的全量注册、按需导入和类型示例。

## 技术栈

| 能力      | 方案                          |
| --------- | ----------------------------- |
| 框架      | Vue 3（`<script setup>`）     |
| 构建      | Vite（library mode）          |
| 语言      | TypeScript                    |
| 包管理    | pnpm workspace（monorepo）    |
| 文档      | VitePress（本站）             |
| 类型声明  | vite-plugin-dts               |

## 仓库结构

```
sh-design/
├── packages/
│   └── sh-design/      # 组件库本体（发布到 npm）
├── docs/               # VitePress 文档与在线预览（GitHub Pages）
├── play/               # 本地组件开发调试场
└── .github/workflows/  # CI：自动部署文档到 GitHub Pages
```

查看[安装说明](/guide/installation)，了解 Vue 版本要求、样式入口和服务端渲染约定。
