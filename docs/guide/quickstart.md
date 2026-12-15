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

以下子路径从 0.2.0 开始提供。已使用根入口和全量样式的项目可保留原写法。只需要一个组件时，可分别导入组件和对应样式。

```ts
import ShWaterfall from 'sh-design/waterfall'
import 'sh-design/waterfall/style.css'
```

| 组件 | 模块 | 样式 |
| --- | --- | --- |
| ShLazyImage | `sh-design/lazy-image` | `sh-design/lazy-image/style.css` |
| ShSeamlessScroll | `sh-design/seamless-scroll` | `sh-design/seamless-scroll/style.css` |
| ShSkeleton 和 vSkeleton | `sh-design/skeleton` | `sh-design/skeleton/style.css` |
| ShWaterfall | `sh-design/waterfall` | `sh-design/waterfall/style.css` |

每个模块支持默认导入和同名导入。指令用 `import { vSkeleton } from 'sh-design/skeleton'`。瀑布流样式包含默认懒图和预览样式。使用多个组件时可统一引入一次 `sh-design/style.css`，避免重复加载公共样式。主题覆盖放在组件样式之后。

前往 [组件](/components/lazy-image) 查看在线示例。
