---
description: Vue3 瀑布流组件 ShWaterfall：虚拟列表 + 触底分页无限滚动，零抖动预留高度，支持瀑布流/网格双布局、图片懒加载，适用于图片流、商品流、内容 Feed。
---

# Waterfall 瀑布流

高性能**虚拟瀑布流 / 网格**容器：内置 [ShLazyImage](/components/lazy-image) 懒加载、触底分页加载、双滚动模式，专为图片流、商品流、内容 Feed 设计。

:::: tip 为什么不抖动、为什么快
**零抖动** —— 卡片高度在布局阶段一次性确定（真实宽高比 → 兜底比例池按下标取模），图片以 `cover` 填充，加载前后 0 回流；`scrollbar-gutter: stable` 防止滚动条出现引起列宽跳变。
**高性能** —— 布局数据绕开深层响应式；虚拟列表每列**二分查找**可视区间，滚动 rAF 节流一帧一算；卡片绝对定位 + `translate3d` GPU 合成；分页追加走**增量布局**，已有卡片不重排。
**可靠触底** —— 加载更多基于 `IntersectionObserver` 哨兵，与滚动来源解耦，容器滚动 / 页面滚动都能触发；内容不足一屏自动续载首屏。
::::

<script setup>
import { ref } from 'vue'

// ===== 共用分页数据（基础用法 / #item / 双滚动 / 虚拟 共享） =====
const layout = ref('waterfall')
const cols = ref(3)
const virtualOn = ref(true)
const selectedImage = ref(null)
const items = ref([])
const loading = ref(false)
const finished = ref(false)
const failed = ref(false)
let page = 0
const PAGE_SIZE = 20
const TOTAL = 80

function fetchPage(p) {
  return new Promise((resolve) => {
    setTimeout(() => {
      const list = []
      for (let i = 0; i < PAGE_SIZE; i++) {
        const id = p * PAGE_SIZE + i
        if (id >= TOTAL) break
        const w = 400
        const h = 300 + ((id * 97) % 400)
        list.push({ id, src: `https://picsum.photos/seed/sh-${id}/${w}/${h}`, width: w, height: h, title: `卡片 #${id}` })
      }
      resolve(list)
    }, 600)
  })
}

async function onLoadMore() {
  if (loading.value || finished.value) return
  loading.value = true
  failed.value = false
  try {
    const list = await fetchPage(page)
    items.value.push(...list)
    page++
    finished.value = !list.length || items.value.length >= TOTAL
  } catch {
    failed.value = true
  } finally {
    loading.value = false
  }
}

// ===== 双滚动模式演示状态 =====
const scrollerDemo = ref('self')

// ===== 入场动画演示状态 =====
const animateDemo = ref(true)

// ===== 底部状态演示：空态 + 独立分页数据（footer 常驻，随滚动呈现三态）=====
const emptyItems = ref([])
const FEED_TOTAL = 40
const feedItems = ref([])
const feedLoading = ref(false)
const feedFinished = ref(false)
let feedPage = 0

async function onFeedLoadMore() {
  if (feedLoading.value || feedFinished.value) return
  feedLoading.value = true
  try {
    const list = await fetchPage(feedPage)
    feedItems.value.push(...list)
    feedPage++
    feedFinished.value = !list.length || feedItems.value.length >= FEED_TOTAL
  } finally {
    feedLoading.value = false
  }
}
</script>

## 基础用法

传入 `items`，监听 `load-more` 加载下一页（追加进数组即可，组件做**增量布局**）；用 `loading` / `finished` 控制底部状态。默认插槽缺省时，组件直接用 `ShLazyImage` 渲染图片。

布局支持 `layout="waterfall"`（瀑布流，最矮列优先）与 `layout="grid"`（等高网格，`grid-ratio` 控制单元格比例），可动态切换列数与间距。

<div class="sh-demo" style="display:block">
  <div style="margin-bottom: 10px; display: flex; gap: 8px; flex-wrap: wrap;">
    <button class="sh-doc-btn" :class="{ on: layout === 'waterfall' }" @click="layout = 'waterfall'">瀑布流</button>
    <button class="sh-doc-btn" :class="{ on: layout === 'grid' }" @click="layout = 'grid'">网格</button>
    <button v-for="n in [2, 3, 4]" :key="n" class="sh-doc-btn" :class="{ on: cols === n }" @click="cols = n">{{ n }} 列</button>
    <span style="color: var(--vp-c-text-2); font-size: 13px; line-height: 26px;">已加载 {{ items.length }} 条</span>
    <span role="status" style="font-size: 13px; line-height: 26px;">{{ selectedImage === null ? '按 Tab 聚焦图片' : '已选中图片 ' + (selectedImage + 1) }}</span>
    <button v-if="failed" class="sh-doc-btn" @click="onLoadMore">加载失败，重试本页</button>
  </div>
  <div style="height: 480px; border: 1px solid var(--vp-c-divider); border-radius: 8px; overflow: hidden;">
    <ShWaterfall
      :items="items"
      :layout="layout"
      :cols="cols"
      :gap="12"
      :loading="loading"
      :finished="finished"
      @load-more="onLoadMore"
      @item-click="({ index }) => selectedImage = index"
    />
  </div>
</div>

<style>
.sh-doc-btn { padding: 3px 12px; border: 1px solid var(--vp-c-divider); border-radius: 6px; font-size: 13px; }
.sh-doc-btn.on { border-color: var(--vp-c-brand-1); color: var(--vp-c-brand-1); }
</style>

接入接口时，请按实际地址替换下方的 `/api/cards`。示例从第 0 页开始，以空数组为结束标志。只有请求成功后才推进页码，失败时可在列表底部重试同一页。

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { ShWaterfall } from 'sh-design'

type Card = { id: number; src: string; width: number; height: number }
const waterfallRef = ref<InstanceType<typeof ShWaterfall> | null>(null)
const items = ref<Card[]>([])
const loading = ref(false)
const finished = ref(false)
const failed = ref(false)
let page = 0

async function onLoadMore() {
  if (loading.value || finished.value) return
  loading.value = true
  failed.value = false
  try {
    const response = await fetch(`/api/cards?page=${page}`)
    if (!response.ok) throw new Error(response.statusText)
    const list: Card[] = await response.json()
    items.value.push(...list)
    page++
    finished.value = list.length === 0
  } catch {
    failed.value = true
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <!-- 默认 scroller="self"：由父容器给定高度，组件内部滚动 -->
  <div style="height: 600px">
    <ShWaterfall
      ref="waterfallRef"
      :items="items"
      :cols="3"
      :gap="12"
      :loading="loading"
      :finished="finished"
      @load-more="onLoadMore"
    />
  </div>
  <button v-if="failed" type="button" @click="waterfallRef?.check()">加载失败，重试本页</button>
</template>
```

## 自定义卡片（#item 插槽）

`#item` 插槽提供 `{ item, index, width, height }`。卡片有图片下方的固定区域（标题 / 操作栏）时，用 `extra-height` 告知组件，布局时会为每张卡片预留该高度，避免渲染后撑高导致抖动。

下方示例用 `#item` 渲染「图片 + 标题栏」，并通过 `extra-height="34"` 预留标题高度：

<div class="sh-demo" style="display:block">
  <div style="margin-bottom: 10px; display: flex; gap: 8px; flex-wrap: wrap;">
    <button class="sh-doc-btn" :class="{ on: layout === 'waterfall' }" @click="layout = 'waterfall'">瀑布流</button>
    <button class="sh-doc-btn" :class="{ on: layout === 'grid' }" @click="layout = 'grid'">网格</button>
    <span style="color: var(--vp-c-text-2); font-size: 13px; line-height: 26px;">已加载 {{ items.length }} 条</span>
  </div>
  <div style="height: 480px; border: 1px solid var(--vp-c-divider); border-radius: 8px; overflow: hidden;">
    <ShWaterfall
      :items="items"
      :layout="layout"
      :cols="cols"
      :extra-height="34"
      :loading="loading"
      :finished="finished"
      @load-more="onLoadMore"
    >
      <template #item="{ item, height }">
        <div class="w-card">
          <ShLazyImage :src="item.src" lazy="observer" fit="cover" :radius="8" :height="height - 34" />
          <div class="w-card-title">{{ item.title }}</div>
        </div>
      </template>
    </ShWaterfall>
  </div>
</div>

<style>
.w-card { display: flex; flex-direction: column; height: 100%; }
.w-card-title { height: 34px; line-height: 34px; font-size: 13px; color: var(--vp-c-text-1); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; padding: 0 4px; }
</style>

```vue
<ShWaterfall :items="items" :cols="3" :extra-height="34" @load-more="onLoadMore">
  <template #item="{ item, height }">
    <div class="card">
      <ShLazyImage :src="item.src" lazy="observer" fit="cover" :radius="8" :height="height - 34" />
      <div class="card-title">{{ item.title }}</div>
    </div>
  </template>
</ShWaterfall>
```

### 键盘操作

基础示例监听了 `item-click`。用 Tab 聚焦默认图片卡片，按 Enter 或空格，会和鼠标点击一样触发一次 `item-click`。可访问名称优先使用数据项的非空 `alt`，缺省时按组件语言和数据下标生成“图片 1”或“Image 1”。没有监听该事件时，图片卡片不会额外占用 Tab 顺序。

提供 `#item` 后，外层卡片保留原有的点击事件，键盘交互由插槽内的原生按钮或链接负责。下例中，点击图片打开详情，点击收藏按钮或用键盘激活它时，`@click.stop` 会阻止同一次操作再打开详情。

```vue
<ShWaterfall :items="photos" scroller="window" :extra-height="36" @item-click="openDetails">
  <template #item="{ item, index, height }">
    <template v-if="typeof item !== 'string'">
      <button
        type="button"
        style="display: block; width: 100%; padding: 0; border: 0"
        :style="{ height: Math.max(0, height - 36) + 'px' }"
        :aria-label="'查看详情 ' + (item.alt || index + 1)"
      >
        <img :src="item.src" alt="" style="width: 100%; height: 100%; object-fit: cover" />
      </button>
      <button type="button" :aria-label="'收藏 ' + (item.alt || index + 1)" @click.stop="favorite(item.id)">
        收藏
      </button>
    </template>
  </template>
</ShWaterfall>
```

## 双滚动模式

- `scroller="self"`（默认）：组件自身是滚动容器，需要父级给定高度——适合后台工作区、弹窗、固定面板。
- `scroller="window"`：组件自然撑开、不产生内部滚动条，跟随页面（或任意祖先滚动容器）滚动——适合 C 端长页 Feed 流。

两种模式的触底加载都由 `IntersectionObserver` 哨兵驱动，虚拟列表照常工作。下方案例可切换两种模式（页面滚动模式下组件会撑开跟随整页滚动）：

<div class="sh-demo" style="display:block">
  <div style="margin-bottom: 10px; display: flex; gap: 8px; flex-wrap: wrap; align-items: center;">
    <button class="sh-doc-btn" :class="{ on: scrollerDemo === 'self' }" @click="scrollerDemo = 'self'">容器滚动</button>
    <button class="sh-doc-btn" :class="{ on: scrollerDemo === 'window' }" @click="scrollerDemo = 'window'">页面滚动</button>
    <span style="color: var(--vp-c-text-2); font-size: 13px;">已加载 {{ items.length }} 条</span>
  </div>
  <div :style="scrollerDemo === 'self' ? 'height: 480px; border: 1px solid var(--vp-c-divider); border-radius: 8px; overflow: hidden;' : 'border: 1px solid var(--vp-c-divider); border-radius: 8px;'">
    <ShWaterfall
      :items="items"
      :scroller="scrollerDemo"
      :cols="cols"
      :loading="loading"
      :finished="finished"
      @load-more="onLoadMore"
    />
  </div>
</div>

```vue
<!-- 容器滚动：父级给定高度，组件内部滚动（默认） -->
<div style="height: 600px">
  <ShWaterfall scroller="self" :items="items" :cols="3" @load-more="onLoadMore" />
</div>

<!-- 页面滚动模式：无需给高度，组件跟随页面滚动 -->
<ShWaterfall scroller="window" :items="items" :cols="2" @load-more="onLoadMore" />
```

:::: tip keep-alive / 隐藏容器下的触底
当组件被 `<keep-alive>` 缓存的页面切走、或祖先被 `display:none` 隐藏时，容器宽度会归 0。此时若按几何判定照常派发 `load-more`，业务方往往会忽略（例如带「失活期间禁止翻页」的守卫），导致内部触底锁被空耗、返回页面后「明明还有数据却滚不动」。

组件已内置三层防护，**业务方无需额外处理**：

1. **不可见即不消耗**——容器宽度归 0 期间跳过触底判定，不派发也不锁定；
2. **恢复可见即复位**——`onActivated` 回到缓存页时立即重测尺寸、解锁并复查触底；
3. **滚动即触发通道**——滚动过程持续复查，覆盖哨兵长期停在视口内、`IntersectionObserver` 不再产生新交叉边的情况。

因此「进详情 → 返回列表 → 继续下滚」可正常续载，无需在业务侧再做激活补偿。
::::

## 关闭虚拟列表

虚拟列表默认开启，只渲染视口和 `buffer` 缓冲区内的卡片。以下场景可用 `:virtual="false"` 渲染已加载的全部卡片。

- 数据量很小，虚拟化的收益可忽略。
- 需要在服务端渲染卡片标题或链接，或在客户端获得完整 DOM 快照。
- 调试时想直接看到全部卡片。

浏览器测量容器后，关闭虚拟化的列表沿用相同的布局算法、绝对定位、触底加载和入场动画。打印或截图前，建议同时关闭动画并等待图片加载完成。

<div class="sh-demo" style="display:block">
  <div style="margin-bottom: 10px; display: flex; gap: 8px; flex-wrap: wrap; align-items: center;">
    <button class="sh-doc-btn" :class="{ on: virtualOn }" @click="virtualOn = true">虚拟开</button>
    <button class="sh-doc-btn" :class="{ on: !virtualOn }" @click="virtualOn = false">虚拟关</button>
    <span style="color: var(--vp-c-text-2); font-size: 13px;">当前 DOM 卡片数：{{ virtualOn ? '视口内' : items.length }} ｜ 已加载 {{ items.length }} 条</span>
  </div>
  <div style="height: 480px; border: 1px solid var(--vp-c-divider); border-radius: 8px; overflow: hidden;">
    <ShWaterfall
      :items="items"
      :layout="layout"
      :cols="cols"
      :virtual="virtualOn"
      :gap="12"
      :loading="loading"
      :finished="finished"
      @load-more="onLoadMore"
    />
  </div>
  <p style="color: var(--vp-c-text-2); font-size: 13px;">打开 DevTools 元素面板，对比「虚拟开 / 关」下 <code>.sh-waterfall__item</code> 节点数量即可验证。</p>
</div>

```vue
<!-- 数据量小或需要完整 DOM 时关闭虚拟列表 -->
<ShWaterfall :virtual="false" :items="items" :cols="3" @load-more="onLoadMore" />
```

### 服务端渲染与水合

默认虚拟模式需要浏览器测量视口后才能生成卡片。要让首屏 HTML 包含文字或链接，请在服务端准备好 `items`，并在客户端水合时使用相同的数据、顺序和配置。服务端不会触发 `load-more`。

```vue
<ShWaterfall :virtual="false" :items="articles" scroller="window">
  <template #item="{ item }">
    <a v-if="typeof item !== 'string'" :href="item.href">{{ item.title }}</a>
  </template>
</ShWaterfall>
```

容器宽度未知时，卡片按数据顺序自然排列，`#item` 的 `width` 和 `height` 暂为 `0`。测量后组件会更新尺寸与位置，首屏可能发生重排。请避免依赖初始尺寸计算比例，也不要在插槽渲染时发起请求。图片仍遵循各自的懒加载策略。

## 入场动画

默认开启。与常见实现不同的两点，也是动画真能被看见的关键：

- **触发时机是「真正进入视口」，而非节点创建**。虚拟列表会提前在视口外 `buffer` 处创建节点，如果挂载就播，卡片滑进视口时动画早已结束——看起来就像没有动画。
- **方向跟随滚动**：下滚时卡片从下方滑入，上滚时从上方滑入，不会出现「倒着飞」的迷向感。

同一批进入视口的卡片会错峰入场；卡片移出渲染范围后再回看会重放（可用 `once` 改为只播一次）。

下方示例可切换开关，并对比「默认」与「只播一次（`once`）」两种动画行为：

<div class="sh-demo" style="display:block">
  <div style="margin-bottom: 10px; display: flex; gap: 8px; flex-wrap: wrap; align-items: center;">
    <button class="sh-doc-btn" :class="{ on: animateDemo }" @click="animateDemo = true">动画开</button>
    <button class="sh-doc-btn" :class="{ on: !animateDemo }" @click="animateDemo = false">动画关</button>
    <span style="color: var(--vp-c-text-2); font-size: 13px;">已加载 {{ items.length }} 条，滚动查看入场效果</span>
  </div>
  <div style="height: 480px; border: 1px solid var(--vp-c-divider); border-radius: 8px; overflow: hidden;">
    <ShWaterfall
      :items="items"
      :layout="layout"
      :cols="cols"
      :animate="animateDemo ? { distance: 90, stagger: 50 } : false"
      :loading="loading"
      :finished="finished"
      @load-more="onLoadMore"
    />
  </div>
</div>

`animate` 支持布尔值和对象两种写法，微调参数只写需要的字段，其余取默认：

```vue
<!-- 关闭 -->
<ShWaterfall :animate="false" :items="items" />

<!-- 微调：位移更大、稍快、取消错峰、只播一次 -->
<ShWaterfall
  :animate="{ distance: 120, duration: 380, stagger: 0, once: true }"
  :items="items"
/>
```

| 字段 | 说明 | 类型 | 默认值 |
| --- | --- | --- | --- |
| `distance` | 入场位移距离（px），越大动感越强 | `number` | `80` |
| `duration` | 动画时长（ms） | `number` | `460` |
| `stagger` | 同批卡片的错峰延迟（ms），`0` 为同时入场 | `number` | `60` |
| `once` | 只在首次进入视口时播放，来回滚动不重放 | `boolean` | `false` |

> 列数 / 布局切换时已有卡片会平滑归位；系统开启「减少动态效果」（`prefers-reduced-motion`）时自动降级为直接显示。

## 底部与空状态自定义

空状态文案用 `empty-text` 或 `#empty` 插槽；底部状态由 `#footer` 插槽整体接管——**提供即常驻渲染**（不再按 loading/finished 二选一），组件透传作用域参数 `{ loading, finished }`，三态文案完全由业务决定。右侧示例带真实分页数据：向下滚动到底，footer 随内容滚动依次呈现「已显示统计 → 加载中 → 加载完成」：

<div class="sh-demo" style="display:block">
  <div style="display: grid; grid-template-columns: repeat(2, 1fr); gap: 12px;">
    <div style="height: 480px; border: 1px solid var(--vp-c-divider); border-radius: 8px; overflow: hidden;">
      <ShWaterfall :items="emptyItems" :cols="2" />
    </div>
    <div style="height: 480px; border: 1px solid var(--vp-c-divider); border-radius: 8px; overflow: hidden;">
      <ShWaterfall
        :items="feedItems"
        :cols="2"
        :gap="12"
        :loading="feedLoading"
        :finished="feedFinished"
        @load-more="onFeedLoadMore"
      >
        <template #footer="{ loading, finished }">
          <span v-if="loading">加载中…</span>
          <span v-else-if="finished">—— 我也是有底线的 ——</span>
          <span v-else>向下滚动加载更多（已显示 {{ feedItems.length }} / {{ FEED_TOTAL }}）</span>
        </template>
      </ShWaterfall>
    </div>
  </div>
  <p style="color: var(--vp-c-text-2); font-size: 13px; margin-top: 8px;">左：空状态（空态分支）｜ 右：常驻 footer，三态随滚动轮换</p>
</div>

```vue
<ShWaterfall :items="items" :loading="loading" :finished="finished" @load-more="onLoadMore">
  <template #footer="{ loading, finished }">
    <span v-if="loading">加载中…</span>
    <span v-else-if="finished">—— 我也是有底线的 ——</span>
    <span v-else>共 {{ total }} 条，已显示 {{ items.length }} 条，向下滚动加载更多</span>
  </template>
  <template #empty><MyEmpty description="什么都没有" /></template>
</ShWaterfall>
```

## 零抖动的高度策略

按优先级取卡片高度，**布局时一次定死，加载前后不变**：

1. 数据带真实尺寸（`width` / `height` 字段，字段名可用 `width-key` / `height-key` 改）→ 按真实宽高比精确计算，与图片完全一致；
2. 没有尺寸 → 从 `ratios` 比例池按**下标取模**取值（确定性：重排/回看结果一致），图片 `cover` 填充。

> 建议接口尽量返回图片原始宽高（大多图床/OSS 都有），可获得像素级还原的瀑布流。

## API

### Props

| 属性 | 说明 | 类型 | 默认值 |
| --- | --- | --- | --- |
| `items` | 数据列表（对象或图片 URL 字符串），分页时往数组追加即可 | `(object \| string)[]` | `[]` |
| `layout` | 布局模式 | `'waterfall' \| 'grid'` | `'waterfall'` |
| `cols` | 列数 | `number` | `2` |
| `gap` | 卡片间距（px） | `number` | `12` |
| `scroller` | 滚动容器：`self` 组件内滚动（父级给高度）/ `window` 跟随页面滚动 | `'self' \| 'window'` | `'self'` |
| `loading` | 是否加载中（触底后不重复触发） | `boolean` | `false` |
| `finished` | 是否已全部加载完 | `boolean` | `false` |
| `animate` | 卡片入场动画：`false` 关闭，传对象微调（见[入场动画](#入场动画)） | `boolean \| object` | `true` |
| `src-key` | 图片地址字段名（默认渲染时用） | `string` | `'src'` |
| `item-key` | 唯一 key 字段名（虚拟列表节点复用） | `string` | `'id'` |
| `width-key` / `height-key` | 原始宽/高字段名，存在时按真实比例零抖动布局 | `string` | `'width'` / `'height'` |
| `ratios` | 无真实宽高时的兜底比例池（height/width），按下标取模 | `number[]` | `[0.75, 0.9, 1, 1.2, 1.35]` |
| `grid-ratio` | grid 布局单元格比例（height/width） | `number` | `1` |
| `extra-height` | 每张卡片的额外固定高度（如标题区，px） | `number` | `0` |
| `virtual` | 是否启用虚拟列表：`true` 仅渲染视口内卡片（万级流畅）/ `false` 全量渲染（数据量小或需完整 DOM：打印/截图/爬虫/测试） | `boolean` | `true` |
| `buffer` | 视口外额外渲染缓冲（px），`virtual=false` 时不生效 | `number` | `300` |
| `threshold` | 哨兵提前量（px），距底部多远触发加载 | `number` | `200` |
| `radius` | 默认渲染 ShLazyImage 的圆角 | `string \| number` | `8` |
| `empty-text` | 空状态文案 | `string` | `'暂无数据'` |

### Events

| 事件 | 说明 | 参数 |
| --- | --- | --- |
| `load-more` | 触底（或内容不足一屏）时触发，在此加载下一页 | — |
| `item-click` | 点击卡片，或用 Enter / 空格激活默认图片卡片 | `{ item, index }` |
| `scroll` | 滚动（rAF 节流） | `{ scrollTop }` |

### Slots

| 插槽 | 说明 | 作用域参数 |
| --- | --- | --- |
| `item` | 自定义卡片内容，缺省渲染 `ShLazyImage` | `{ item, index, width, height }` |
| `footer` | 底部状态（提供即常驻渲染，替代原 `loading` / `finished` 插槽） | `{ loading, finished }` |
| `empty` | 空数据内容 | — |

### Expose

| 方法 | 说明 |
| --- | --- |
| `relayout()` | 手动全量重排 |
| `scrollTo(top, smooth?)` | 滚动到指定位置（`self` 模式） |
| `check()` | 主动检查是否需要触发 `load-more` |

### 失败恢复与尺寸变化

请求完成后请在 `finally` 中将 `loading` 恢复为 `false`。若没有新增数据，组件会暂停自动续载，避免在空页反复请求。确认没有下一页时设置 `finished`。需要重试时可在按钮上使用 `@click="waterfallRef?.check()"`，其中 `waterfallRef` 绑定组件的 `ref`。

分页时向原响应式数组 `push` 可保留增量布局。可见项的响应式宽高变化会更新布局。批量修改屏幕外数据或非响应式对象后，请调用一次 `relayout()`。

使用唯一且稳定的 `item-key`。在响应式数组中原地替换可见卡片时，即使新旧卡片宽高相同，组件也会按新 key 同步入场动画，无需手动滚动或重排。
