# 组件兼容性检查

仓库根使用 Node 22.22.1、pnpm 11.7。先 pnpm build，脚本只测试 dist。不要在构建失败时使用旧产物。

```powershell
pnpm --filter sh-design test
npm install --prefix "$env:TEMP/sh-design-browser" --no-audit --no-fund playwright-core@1.58.2
pnpm --filter sh-design test:browser
$env:NODE_ENV='production'
node packages/sh-design/tests/perf.mjs
```

## 第二轮升级验收

在仓库根运行 `pnpm check:library`，按目录、lint、类型、构建、消费者与运行时的顺序检查。消费者在严格 Bundler 和 NodeNext 下分别编译，包含有效配置与有意传错参数的反向用例。旧快照仍只记录原来的四个组件，新增组件的运行时契约由 `contract.mjs` 单独检查。

构建成功后运行 `node packages/sh-design/tests/packed.mjs`。脚本创建临时项目，离线打包并安装 tgz，沿用本地 Vue 作为 peer，验证六个组件的全量及按需注册、严格类型、根和子路径各自的 JS 与样式。测试结束只清理本次创建的临时目录。

`pnpm --filter sh-design test:browser` 验证缓存图片水合、键盘焦点、触摸拖动、嵌套配置和两种预览共存。运行 `pnpm docs:build` 后可用 `node docs/scripts/check-preview.mjs` 验证站内导航、双尺寸布局、配置切换和图库。两个浏览器脚本共用下方的 Playwright 设置。

Playwright 可用 SH_DESIGN_PLAYWRIGHT_PATH 指向已安装的 playwright-core 目录。浏览器使用本机 Edge，拦截所有请求，本地提供 Vue 和产物。基线为 Edge 154、360×800 和 1280×800、减少动态效果。比较关键几何、样式和真实交互，不代表全平台像素一致。只有经评审的设计变更才可使用 browser.mjs --update。api.json 固定运行时属性、默认值、事件名与导出。consumer.ts 编译既有使用方式。

## a31adc9 基线

0.1.2 的 Vue 3.5.40 模拟渲染器、三列、关闭入场动画。每组预热一次，五次中位数，单位 ms。追加 1000 项，再替换整个数据集，变宽重排后滚动到中间。使用相同环境比较趋势，耗时不作为跨机器硬阈值。

|初始项数|挂载|追加|替换|重排|滚动|滚动后节点数|
|---|---|---|---|---|---|---|
|10000|29.97|6.32|32.07|19.22|0.85|23|
|50000|163.43|5.38|115.97|104.39|0.62|15|

Vite 内存打包，Vue 外置、无 CSS，gzip 字节。LazyImage 14150，SeamlessScroll 14153，Skeleton 14154，Waterfall 14154，默认插件 17477。四次按需引入均包含四个组件。

## 第六批复验（2026-12-15）

同一脚本和生产模式，取独立测试的五次中位数。几何重排和挂载耗时下降，追加、滚动的本次样本略慢。测试渲染器不包含浏览器布局、绘制、图片解码，毫秒数不能换算成真实帧率。

|初始项数|挂载|追加|替换|重排|滚动|滚动后节点数|
|---|---|---|---|---|---|---|
|10000|24.81|7.47|32.83|12.38|1.25|23|
|50000|83.78|5.79|99.28|50.86|0.81|15|

|入口|基线 JS gzip (B)|本次 JS gzip (B)|本次未压缩 CSS (B)|
|---|---:|---:|---:|
|ShLazyImage|14150|10891|6128|
|ShSeamlessScroll|14153|2423|1255|
|ShSkeleton|14154|1200|4898|
|ShWaterfall（含懒图）|14154|14221|9100|
|默认插件|17477|19419|13957|

21 项 Node 运行时测试通过。Edge 双尺寸检查保留第一批几何与计算样式快照，另测单份样式隔离、正常速度动画、悬停恢复和 KeepAlive 切换。浏览器用例需要完整构建结束再运行，避免读取正在重建的共享文件。

实际安装在仓库 node_modules 下的临时消费者目录，使用本地 Vue 3.5.40 作为 peer。通过 npm pack --ignore-scripts 打包后离线安装 tgz，严格 TS 不跳过声明检查。常规 Vite 消费项目分别从根和子路径导入每个组件及其 CSS，八组均通过，瀑布流包含所需懒图。根入口使用相对共享块，手工分发 dist 时请保留完整目录。
