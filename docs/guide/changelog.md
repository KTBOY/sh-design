# 更新日志

本页记录 **sh-design 组件库** 的版本变更，遵循 [语义化版本 SemVer](https://semver.org/lang/zh-CN/)。

> 说明：这里只记录**组件库**相关的改动（组件、Composable、公共 API）。纯文档 / 站点 / CI 等工程改动一般不单独收录。

## 0.3.0

2026-12-31

### ✨ 新增

- `ShImageViewer` 支持从按钮、列表或缩略图打开独立预览。通过 `v-model` 控制显示，沿用内置预览的缩放、拖动、旋转和快捷键，支持单独引入组件和样式。
- `ShConfigProvider` 支持局部明暗主题、中英文、文案和 CSS 变量覆盖，支持嵌套和预览弹层。没有配置时沿用原有外观和中文文案。
- 四组件提供可直接用作业务输入的 `*PublicProps` 类型，保留原 `*Props`，声明兼容 Bundler 和 NodeNext 模块解析。

### 🔧 修改

- 图片预览可用键盘打开，关闭后归还焦点。监听点击的默认瀑布流卡片支持键盘操作。无缝滚动在内容获得焦点时暂停，副本不重复参与 Tab 导航。深度骨架加载期间阻止误操作。
- `ShLazyImage` 服务端输出原生 URL 图片。`ShWaterfall` 在关闭虚拟化时输出卡片内容，浏览器挂载后按真实尺寸定位。

### 🐛 修复

- 图片预览在退场动画提前结束后立即同步关闭状态，支持快速重新打开。触摸拖动图片后可以直接点按关闭按钮。
- `ShWaterfall` 原地替换等尺寸、不同 key 的卡片后，新卡片正常入场。
- `ShLazyImage` 动态切换懒加载策略或预加载距离时重新评估观察条件，空地址的 loader 结果走失败回调。
- `ShSeamlessScroll` 反向静态内容重置后留在原位，短内容高速滚动时正确回绕并累计轮数。

## 0.2.0

2026-12-15

### ✨ 新增

- 四个组件新增可选的独立 JS、类型和样式入口，见[快速上手](/guide/quickstart)。每个模块支持默认导入和同名导入，并配独立样式 `sh-design/<组件名>/style.css`；保留根导出、全量注册和原样式路径。
- `ShLazyImage` 支持动态调整或停止轮询（`poll-interval` 设为 `0`）；观察模式下的轮询可随可见性暂停和恢复。

### 🔧 修改

- 图片预览宿主被 KeepAlive 停用时关闭弹层并恢复页面滚动。瀑布流滚动时复用未变化的可见范围。
- 缺少观察器的环境下，瀑布流与无缝滚动通过窗口变化重新测量，深度骨架使用普通遮罩。

### 🐛 修复

- `ShLazyImage` 丢弃失效的异步结果，修复卸载后才返回的 Blob 未释放问题。
- `ShWaterfall` 修复网格列数与数据同时更新时的异常；可见项宽高更新后重新布局；无数据进展时停止自动续载，支持用 `check()` 重试。

## 0.1.2

2026-10-16

### ✨ 新增

- `v-skeleton.deep` 支持在真实节点上添加 `data-sh-skeleton-group` 按可见后代合并视觉行，以及 `data-sh-skeleton-width` / `data-sh-skeleton-height` 正数像素提示，只调整绘制尺寸，无需另写骨架模板。

### 🔧 修改

- `v-skeleton.deep` 改为加载期间按需合帧测量真实文本行、图片与有尺寸的空元素，在独立裁剪层绘制；保留真实 DOM、容器背景和圆角，支持嵌套文本、`display: contents`、边框、滚动及普通二维缩放。内容更新会重新测量，关闭 / 切换模式 / 卸载时释放观察器、监听和帧并恢复定位与相关属性。默认 mask、`ShSkeleton` props、`#template` 与公开 `.sh-skeleton__block` 保持不变。

### 🐛 修复

- `v-skeleton` 修复对象参数 `deep` 被忽略、同引用选项更新不生效，以及深度模式父子文本重复涂色、flex / grid 容器误填、图片只有空位和系统减少动态效果失效的问题。
- `v-skeleton.deep` 修复独立绘制层丢失来源作用域的骨架颜色、微光时长和默认圆角：文本流、媒体及显式 group 保留局部主题，inline 主题变化按需分段，删除覆盖可回退，并随祖先 / 根主题变化更新，避免暗黑切换残留旧 token。

## 0.1.1

2026-10-10

### 🐛 修复

- `ShWaterfall` 修复 keep-alive 失活（或祖先 `display:none`）返回后，滚动触底不再触发 `load-more` 的卡死问题。根因：容器宽度归 0 时内部重排会派发一次「幽灵 load-more」并消耗触底锁 `armed`，若父组件此时忽略该事件（如带失活守卫防无限翻页），`armed` 因 loading / items 均不变而永久无法复位，返回列表后哨兵又不再产生新交叉边，触底彻底失效。现三层防御：① 容器不可见（宽度归 0）时不消耗 `armed`；② `onActivated` 恢复可见即复位并复查触底；③ 滚动路径补一次非强制触底检查，使「滚到底」始终是活的触发通道。业务方无需再自行加激活脉冲规避。

## 0.1.0

2026-09-21

### 🔧 修改

- ⚠️ Breaking: `ShWaterfall` 移除 `#loading` / `#finished` 插槽与 `loading-text` / `finished-text` props，改为常驻 `#footer` 作用域插槽（提供即渲染，透传 `{ loading, finished }`）。原设计按状态在两插槽间二选一，业务方使用自带三态的底部提示组件时「有更多但空闲」的中间态无处展示。
- `ShWaterfall` 空态区（`items` 为空）的加载态简化为一律渲染内置 spinner，不再走插槽与文案。

> 升级提示：原 `#loading` / `#finished` 两插槽的内容合并进单个 `#footer`，用作用域参数 `loading` / `finished` 自行分支；仅改文案的场景改在 `#footer` 内写死即可。暂不升级可锁定 `sh-design@0.0.9`。

## 0.0.9

2026-09-06

### ✨ 新增

- `ShLazyImage` 新增**全屏图片预览**能力（默认关闭）：
  - `preview` 开启后，图片加载完成悬浮显示预览遮罩（内置眼睛图标 + 「预览」文案，`#preview-mask` 插槽可自定义），点击打开全屏查看器。
  - 查看器支持：滚轮/按钮/↑↓ 键缩放（乘法步进 `preview-zoom-rate`，范围 `preview-min-scale` ~ `preview-max-scale`）、按住拖拽平移、左右 90° 旋转、「1:1 / 适应窗口」切换（空格键）、`ESC` / 点击遮罩 / × 关闭、打开期间锁定页面滚动。
  - `preview-src-list` 传入多张图时可在查看器内左右切换（按钮 / ← → 键，循环）并显示页码，`preview-initial-index` 指定初始位置。
  - 新增 `switch` / `close` 事件（载荷 `{ index, url }`）；查看器层级可经 CSS 变量 `--sh-image-viewer-z-index`（默认 `2000`）调整。

### 🔧 修改

- `ShLazyImage` 的 `error-text` 支持传空值（`:error-text="false"` / `:error-text="null"` / `error-text=""`）：文案为空时**不渲染文案节点**，仅展示兜底图；此前空文案也会渲染一个空 `<span>`，在兜底图下方多占一处位置（行高 + 8px 间距）。传 `true` 使用默认文案 `'加载失败'`（不传时默认行为不变），`#error` 插槽作用域 `text` 恒为 `string`。
- `ShSeamlessScroll` 修复两处属性变更不生效：`speed` 在停止状态下从 `0` 改为大于 `0` 时，滚动动画现在会自动重启；`force` 切换时会重新测量容器与内容尺寸，避免布局结果滞后。

## 0.0.8

2026-08-23

### ✨ 新增

- 新增 `ShSkeleton` 骨架屏组件与 `v-skeleton` 自定义指令（组件库首个指令）：
  - **组件模式**：`loading` 一键切换骨架/真实内容，支持头像 + 标题 + 段落组合、`variant` 单形状（text/circle/rect/image）、`rows` / `row-width` / `count` / `throttle` 防闪、`#template` 插槽完全自定义骨架布局。
  - **指令模式**：`v-skeleton="loading"` 直接"骨架化"现有元素——隐藏子内容、原位覆盖微光遮罩（遮罩尺寸与圆角自动跟随元素自身），布局零偏移，零模板成本；`v-skeleton.deep` 深度模式逐后代骨架化，每个子元素按自身形状变微光块，适合复杂卡片。
  - 微光扫过动画与 `ShLazyImage` 骨架一致，颜色/时长可经 `--sh-skeleton-*` CSS 变量定制，适配 `prefers-reduced-motion`。
- `ShWaterfall` 新增 `virtual` 属性（默认 `true`）：控制是否启用虚拟列表。`true` 仅渲染视口内（含 `buffer`）卡片，万级数据也流畅；`false` 一次性渲染全部卡片、不按视口裁剪，适用于数据量小或需要完整 DOM（打印 / 截图 / 爬虫 / 测试快照）的场景。布局算法、绝对定位与高度预留机制在两种模式下完全一致，关闭虚拟不影响触底加载与入场动画。

## 0.0.7

2026-07-27

### 🔧 修改

- ⚠️ Breaking: 移除 `ShCopyButton` 组件及其文档页。该组件为早期验证工程链路的示例组件，不属于组件库的业务定位。
- ⚠️ Breaking: 同步移除仅由 `ShCopyButton` 使用的 `useClipboard` 组合式函数与 `copyText` 工具方法（两者原从包根导出）。

> 升级提示：仍需复制能力的项目请直接使用原生 `navigator.clipboard.writeText()`，或锁定 `sh-design@0.0.6`。

### 🐛 修复

- `ShWaterfall` 入场动画几乎看不到：原本动画绑在节点挂载上，而虚拟列表会提前在视口外 `buffer` 处创建节点，卡片滑进视口时动画早已播完。现改为卡片**真正进入视口**时才播放，无论数据是本地已有还是分页请求回来的都一致生效。
- `ShWaterfall` 上滚时动画方向错误：入场位移方向现在跟随滚动方向（下滚从下方滑入、上滚从上方滑入），不再出现「倒着飞」。

### ✨ 新增

- `ShWaterfall` 的 `animate` 支持传对象微调入场动画：`{ distance, duration, stagger, once }`（只写需要的字段，其余取默认）；同批卡片错峰入场，`once` 可设为只播一次。`:animate="false"` / 默认 `true` 的写法保持不变，无破坏性变更。
- `ShWaterfall` 适配系统「减少动态效果」偏好（`prefers-reduced-motion`），自动降级为直接显示。

## 0.0.6

2026-07-27

### ✨ 新增

- 新增 `ShWaterfall` 瀑布流组件：
  - **双布局**：`layout="waterfall"` 瀑布流（最矮列优先）/ `layout="grid"` 等高网格（`grid-ratio` 控制单元格比例），支持动态切换列数与间距。
  - **虚拟列表 + 分页加载**：只渲染可视区±`buffer` 内的卡片（每列二分查找）；触底基于 `IntersectionObserver` 哨兵触发 `load-more`，`loading` / `finished` 控制底部状态，内容不足一屏自动续载。
  - **零抖动**：卡片高度布局时一次性确定（真实宽高比 → `ratios` 兜底比例池按下标取模），加载前后 0 回流；`scrollbar-gutter: stable` 防滚动条引起列宽跳变。
  - **双滚动模式**：`scroller="self"`（固定高度容器内滚动）/ `scroller="window"`（自然撑开跟随页面滚动）。
  - **性能**：布局数据绕开深层响应式，分页追加增量布局不重排已有卡片，滚动 rAF 节流，卡片 `translate3d` GPU 合成，容器尺寸变化自动重排（ResizeObserver）。
  - 默认以 `ShLazyImage` 渲染图片（骨架屏 + 淡入 + 失败兜底），`#item` 插槽完全自定义卡片（`extra-height` 预留标题区）；`#loading` / `#finished` / `#empty` 插槽与对应文案属性自定义底部与空状态。
  - 入场动画（上滑回弹）默认开启，`animate` 可关；暴露 `relayout()` / `scrollTo()` / `check()` 方法；事件 `load-more` / `item-click` / `scroll`。

### 🔧 修改

- 放宽 Vue 版本要求：`peerDependencies` 由 `^3.3.0` 放宽至 `^3.2.0`（构建产物仅使用 Vue 3.2 已有的运行时 API，Vue 3.2 项目可正常安装使用）。

## 0.0.5

2026-07-25

### ✨ 新增

- `ShSeamlessScroll` 新增 `wheel` 属性：悬停暂停时支持滚轮手动滚动，进度与自动滚动无缝衔接（滚到边界自动循环），悬停期间不带动页面滚动。

## 0.0.4

2026-07-24

### ✨ 新增

- 新增 `ShSeamlessScroll` 无缝滚动组件：支持上/下/左/右四向滚动、悬停暂停、步进滚动（`single-step` + `single-wait`）、动态启停（`active`）与实时调速（`speed`，px/秒）。
- 性能：动画循环绕开 Vue 响应式（每帧直接写 `transform`，零重渲染），`translate3d` + `will-change` GPU 合成，离开视口自动暂停（IntersectionObserver），内容变化自动重测（ResizeObserver）。

## 0.0.3

2026-07-24

### ✨ 新增

- `ShLazyImage` 新增自定义加载器 `loader`（返回 URL 或 Blob，Blob 自动 `createObjectURL` 并在切换/卸载时回收），可对接鉴权图片接口。
- `ShLazyImage` 新增 `lazy="observer"` 视口懒加载模式（IntersectionObserver + `root-margin` 预加载）。
- `ShLazyImage` 新增 `poll-interval` 轮询刷新与 `keep-previous-on-reload`（刷新时保留上一张、失败不闪断）。
- `ShLazyImage` 新增 `skeleton` 骨架屏开关与 `placeholder-src` 占位图属性。

### 🔧 修改

- ⚠️ `ShLazyImage` 的 `load` / `error` 事件载荷调整为对象：`load` → `{ url }`，`error` → `{ error }`（原为原生 `Event`）。
- `ShLazyImage` 内部状态新增 `idle`（`observer` 模式尚未进入视口时）。

## 0.0.2

2026-07-24

### ✨ 新增

- 新增 `ShLazyImage` 懒加载图片组件：骨架屏占位、原生懒加载、加载淡入；**加载失败兜底**（展示兜底插图 + 文案），支持通过 `#error` 插槽完全自定义（作用域参数 `{ src, text }`），并提供 `error-text` / `error-src` / `show-error-image` 等属性。

## 0.0.1

2026-07-24

### 🎉 首次发布

- 新增 `ShCopyButton` 复制按钮组件：一键复制文本，内置成功反馈，支持 `type` / `size` / 自定义文案。
- 新增 `useClipboard` 组合式函数：响应式 `copied` 状态 + 复制能力。
