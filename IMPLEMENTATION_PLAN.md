# IMPLEMENTATION_PLAN

## 需求背景与范围

保持 sh-design 四组件、指令、导入和注册方式、类型、样式与交互效果。按六批推进，每批完成自测、独立验证、审查及必要返工后自动进入下一批。预期差异限于消除错误回写、无效请求、错误布局和资源浪费，并增加可选的组件子路径。已有消费者无需迁移。

不重做视觉、不改业务数据协议、不增运行时依赖、不调整 Vue 下限、不升级版本、不手改生成文件、不提交、推送、部署或发布。假设新增子路径沿用组件目录名，独立 CSS 以可验证的等效样式为前提。性能收益须有同环境对照。

## 项目现状

- 首次检查为 `main`，HEAD `a31adc9`。未跟踪的 `.agents/`、`.codex/`、`AGENTS.md`、`plans/agent-workflow/`、`packages/sh-design/scripts/check-consumer.mjs` 均保留。规划中观察到并行作者新增测试目录并修改库清单的 scripts。勿覆盖、重置或把这些工作误作干净基线。
- 下文 P 表示 `packages/sh-design/`，C 表示 `packages/sh-design/src/components/`，D 表示 `docs/components/`。根与 P 的 `package.json` 均为 0.1.2。依据 `AGENTS.md` 和 `agent.md` 第 4、6、7、11 节采用 Node ≥22.13，实测 Node 22.22.1、pnpm 11.7.0、Vue 3.5.40、Vite 5.4.11、TypeScript 5.6.3、vue-tsc 2.1.10。P 的 Vue peer 为 `^3.2.0`。根 `tsconfig.json` 开启 strict 且有源码 paths，P 的配置清空 paths。文档站、源码类型检查均不能证明发布包可用。
- 调用链为 D 下原示例 → C 下各目录 `index.ts` 的具名与默认组件、类型、`withInstall` → 同目录 `src/*.vue` 与 props/emits 定义。C 的 `index.ts` 汇总具名导出，P 的 `src/index.ts` 经 `src/utils/install.ts` 的 `makeInstaller` 注册四组件并显式注册 `app.directive('Skeleton', vSkeleton)`，同时导出插件、install、version 和工具。P 的 `vite.config.ts` 从单一入口构建 ESM、CJS，外置 Vue，用 vite-plugin-dts 镜像声明。`src/styles/index.css` 引入 var.css、skeleton.css，另有 SFC scoped 样式。

下表为改前契约和改后验收依据。完整默认值、导出名和事件名以首批核对的 `P/tests/api.json` 为准，不以刷新快照消除回归。保留原 DOM 层级、类、动画、插槽时机与 `--sh-*` 覆盖顺序。

|旧用法和出处|必须保持的行为|
|---|---|
|D/lazy-image.md 第 262 行 `:loader="() => screenshot(...)"`|loader 优先，仍为无参 Promise，lazy 默认 true、fit 为 cover、轮询默认 0、保留旧图默认 false。load 传 {url}、error 传 {error?}、switch/close 传 {index,url}。保留 placeholder、error 的 {src,text}、preview-mask 和默认插槽。|
|D/seamless-scroll.md 第 127 行 `:active="active" :speed="speed"`|默认向上 40 px/s，active 和 hoverPause 为 true。保留默认插槽副本、轮播方向、步进停顿、滚轮、loop(count) 和 reset()。|
|D/skeleton.md 第 137、376 行 `:loading="basicLoading"` 和 `v-skeleton.deep`|默认 loading=true、rows=3、throttle=0，保留默认与 template 插槽、普通遮罩、深度测量、对象同引用更新、分组与尺寸提示。无新增事件或实例方法。|
|D/waterfall.md 第 354 行 `:items="items" :loading="loading" :finished="finished" @load-more="onLoadMore"`|默认 waterfall、2 列、gap=12、self、virtual 和 animate 开启。保留无参 load-more、item-click 的 {item,index}、scroll 的 {scrollTop}，item 的 {item,index,width,height}、footer 的 {loading,finished} 和 empty 插槽，relayout()、scrollTo(top,smooth?)、check()。默认卡片依赖 ShLazyImage。|

## 技术架构与模块设计

1. **先冻结契约与复现条件。** 通过 Node 内置测试、Vue SSR、Vite 消费构建和本地浏览器记录基线。用可控 Promise、计时器、观察器与固定尺寸数据控制顺序，不依赖外网图片。对已有缺陷先写可失败用例，保留触发步骤与实际值，修复后相同断言必须通过。
2. **懒图按有效资源代次提交结果。** `lazy-image.vue` 的 `runLoader` 目前共用 requesting，`start` 仅启动一次，监听限于 src。切源、切模式、卸载使旧任务失效，校验成功、失败、finally、原生图片事件及旧观察回调。只释放组件创建且不再展示的 URL，保留上一张成功图直至替换成功。轮询随间隔变化重设，0 停止，当前代次最多一个在途请求和一个定时器。保留首次入视门槛及 loader 优先级。单测覆盖内联函数随父渲染重建，避免事件导致自触发请求链。外部 Promise 不能强行取消，不改变参数签名。
3. **瀑布流把数据进展、几何与触底分开。** `waterfall.vue` 目前 items/length 和布局参数分开监听，`appendLayout` 可读到旧 buckets。用同轮最终输入决定一次布局，列数、布局、有效宽度、比例和尺寸字段配置等失效优先 `rebuild`，仅稳定布局下的同数组尾增才增量。复用 `cellHeightOf` 取整、最短列选择及 `visibleRects` 每列二分。高度变化更新可见区并复查触底，零宽/失活不消费请求，恢复后重测。普通非响应式数据原地改动保留手动 relayout 路径。
4. **触底去重。** `maybeLoadMore` 统一接收哨兵、滚动和 nextTick 几何检查。发出前闭锁，loading/finished 抑制请求。loading 结束且没有数据进展时停止自动续载，空数组重新赋值也不能循环。追加后未满屏可继续，明确重置、有效离底再进入或主动 check 可恢复，验证重复信号不会并发。兼顾 self/window、阈值切换与 KeepAlive。
5. **按需复用生命周期工具。** 在缺陷修复后识别实际重复点，优先抽取私有的幂等清理、可取消单帧合并或观察订阅，至少两个调用点复用才抽公共层。资源在客户端订阅，实例拥有释放函数，解绑后丢弃排队回调。若合并观察器，按 document、root、margin、threshold 分组，最后一项退出时断开并清空登记。连续动画与单帧测量保持各自语义，无常驻全局循环。指令允许独立于组件 setup 运行。
6. **按需打包。** 复用四个现有组件入口和总入口，以 Vite 命名多入口分别输出 js/cjs 和正确扩展名的共享块。根路径保留 dist/sh-design.js、dist/sh-design.cjs、dist/index.d.ts。显式增加 `./lazy-image`、`./seamless-scroll`、`./skeleton`、`./waterfall` 的 types/import/require，沿用组件默认与具名导出。保证同格式导入组件身份一致。保留 `./package.json`、两条旧 CSS 路径、CSS 副作用声明和完整 dist 发布清单。优先使用现有构建链生成样式，独立样式需包含令牌、依赖样式与 scoped 选择器，骨架含指令，瀑布流含懒图和预览。不得依靠正则切割 CSS。独立样式无法验证等效时保留全量样式并记录限制，不暴露残缺入口。

## 文件修改清单、依赖与实施步骤

工作量按实现/验证分别估计。小为现有路径单点，中为多状态或跨文件。计划共 16 项，六批串行，批内仅写集和依赖均独立者可并行。G1 至 G6 表示该批全部任务完成自测 → tester 独立复测 → reviewer 审查最新差异及新增文件 → 主控核准。每道门只依赖本批与更早工作。各批统一执行 A0 和 A8 的差异审查，另执行表中专项。专项断言随对应批次由测试脚本作者独写 P/tests/{runtime,browser,perf,contract}.mjs，禁止用更新快照代替修复。初次成文后仅主控写计划状态与证据。

|编号|负责人|前置|只读参考|写入路径|具体步骤及工作量（实现/验证）|验收编号|状态|
|---|---|---|---|---|---|---|---|
|T11|planner|无|AGENTS.md、agent.md、P 清单及入口、D|IMPLEMENTATION_PLAN.md|核对四组件契约、风险、任务依赖和验收。中/小|A1|通过|
|T12|测试脚本作者|初始工作树|P/src、P/scripts/check-consumer.mjs、D|P/tests/{api.json,browser-baseline.json,consumer.ts,contract.mjs,runtime.mjs,browser.mjs,perf.mjs}，P/package.json 仅 scripts|固定契约与旧消费者，新增可重复执行的运行时、浏览器和性能场景，基线与故障分列。中/中|A1、A2、A3|通过|
|T21|frontend-executor|G1|lazy-image.ts、D/lazy-image.md|C/lazy-image/src/lazy-image.vue|切源隔离、Blob 回收、轮询配置更新与旧事件过滤。中/中|A2|通过|
|T22|frontend-executor|G1|waterfall.ts、D/waterfall.md|C/waterfall/src/waterfall.vue|合并布局决策、修复尺寸失效与空转、验证恢复续载。中/中|A3|通过|
|T23|文档作者|T21、T22|两项实际差异|D/{lazy-image,waterfall}.md、docs/guide/changelog.md|补充不改旧用法的复现示例、边界和未发布修复记录。小/中|A7|通过|
|T31|frontend-executor|G2|四组件资源创建与销毁点|P/src/utils/ 下新增必要私有模块及对应 C 下接入点|提取有复用收益的最小工具，业务锁与布局状态留在组件；记录放弃抽取的依据。中/中|A4|通过|
|T32|测试脚本作者|T31|私有工具和接入点|P/tests/{runtime,browser,perf}.mjs|补同目标多实例、不同配置、取消后迟到回调与资源计数断言。小/中|A4|通过|
|T41|frontend-executor|G3|D/lazy-image.md、T21|C/lazy-image/src/|减少重复观察与资源替换，核对 image-viewer.vue 的关闭定时器、键盘和 body 还原。中/中|A2、A5|通过|
|T42|frontend-executor|G3|D/seamless-scroll.md|C/seamless-scroll/src/|检查 schedule/tick/stop 的唯一帧、measure 尺寸与方向切换，减少空闲工作，保留 transform 直写。中/中|A5|通过|
|T43|frontend-executor|G3|D/skeleton.md|C/skeleton/src/|优化 throttle 及 directive.apply/clear、createDeepSkeleton 的无效测量和清理，保留读写分离。中/中|A5|通过|
|T44|frontend-executor|G3|D/waterfall.md、T22|C/waterfall/src/|减少重复视口同步、syncEnter 和重排，保持虚拟/全量及动效一致。中/中|A3、A5|通过|
|T45|文档作者|T41–T44|四项实际差异|D 下四组件页、docs/guide/changelog.md|同步四页验证示例，未发布条目仅记录可观察变化。小/中|A7|通过|
|T51|打包作者|G4|P/src/index.ts、C 各 index.ts、P/src/styles|P/vite.config.ts、P/package.json 的 exports、必要的 P/scripts/ 样式构建脚本及 build 命令|增加多入口与声明映射，验证旧样式后试独立样式，比较实际依赖闭包。中/中|A6|通过|
|T52|测试脚本作者|T51|P/dist、P/package.json|P/tests/{contract.mjs,consumer.ts,browser.mjs}|扩展子路径双格式、声明、样式、打包内容及无关组件排除断言，保留根基线。中/中|A6|通过|
|T53|文档作者|T51|实际通过的入口|docs/guide/{quickstart,changelog}.md、P/README.md|保留旧导入，将新路径作为可选示例，仅列已验证 CSS。小/中|A6、A7|通过|
|T61|tester → reviewer → 主控|G5|全部本次差异、基线和构建物|无源码写入，主控更新本计划|从最终工作树串行重建，复跑全部场景，核对未跟踪文件、风险和证据，完成 G6。小/中|A0–A8|通过|

## 技术难点、性能优化策略与兼容性

- 用相同浏览器、数据、视口、构建选项与外置 Vue 对照，首次预热后至少三轮取中位数。保存版本、样本、耗时、观察器/监听/帧/URL 计数、渲染节点数及消费构建 gzip 字节。重点看多图、频繁启停、深层 DOM、万项列表的滚动与小批追加。单帧只处理一次同类无效化，静止且无待办时无持续测量，卸载后资源回到基线。禁止为降低数字改变缓冲区、视觉和事件节奏。
- 不对万项列表做逐帧全量扫描或深监听，保持增量追加和每列二分。比较实际可见区与全量布局切片。若原地尺寸变更需要全量追踪，先用复现量化成本，保留既有 relayout()。内联 loader 的引用不等价于业务身份，必须验证父事件反馈和真实切换两条路径。遇到不能兼顾的契约交主控重评。
- SSR 导入、渲染不读浏览器全局。缺 IntersectionObserver 时懒图立即加载、触底用几何检查；缺 ResizeObserver 时以挂载测量、窗口变化和可用的手动重排兜底。深度测量能力受限时保留普通遮罩并可清除。优先使用已有 Vue、Vite 与 Node API。明确记录 Vue 3.2 与真实设备是否实际验证。
- 分批保留差异和基线。回退时只撤本次受影响补丁。共享工具收益不成立则恢复局部实现并保留第二批修复。多入口不兼容时同步撤下对应 exports、示例与构建配置，重建并复验旧路径。不可用旧 dist 掩盖失败，不重置并行工作。

## 测试方案与验收标准

命令在仓库根串行执行。A0 为各批公共检查，B 为 `pnpm --filter sh-design test:browser`，F 为 `pnpm --filter sh-design test:perf`。浏览器基线见 P/tests/browser-baseline.json，使用现有 Edge 与 Playwright，必要时按脚本指定 SH_DESIGN_PLAYWRIGHT_PATH。F 当前使用 Vue 测试渲染器，不能据此推断真实浏览器帧率。记录每条命令退出码、关键实际值、截图或日志位置、对应差异和未测原因。首批已知失败只作为明确复现的基线，G2 起修复场景必须转绿。新增回归不得带入下一批。

|编号|环境和前置|命令或操作|可观察预期|实际证据|结论|
|---|---|---|---|---|---|
|A0|各批合并后先查 git status，保护 src/version.ts、dist|依次 `node scripts/check-components.mjs`、`pnpm typecheck`、`pnpm build`，成功后 `node packages/sh-design/scripts/check-consumer.mjs`、`pnpm --filter sh-design test`|目录同步、严格类型、构建、根 ESM/CJS、安装、指令、CSS、声明、旧消费者与 SSR 通过|见 G6|通过|
|A1|首批，产品代码未改|A0、B、F；逐项比对原示例、快照及模板依赖|四组件均有契约、运行样本和可比指标，已知故障有触发步骤及实测；无循环依赖|见 G1|通过|
|A2|本地图片、受控延迟及失败|B，慢 A 后快 B、迟到拒绝、Blob→URL→Blob、卸载后完成、入视前切源、轮询正数→变更→0、内联回调父更新|仅最新结果和事件，保留旧图开启时失败仍显示成功图；过期 finally 不解新锁，计时器不叠加，无 URL 泄漏或重复撤销|见 G2|通过|
|A3|固定宽高与卡片数据|B，同轮 grid 从 2 改 3 列并 push 第 3 项，反向减列，变宽、只变高、改宽高字段、隐藏再恢复；空页反复切 loading、替换空数组、有效追加、finished 与 check|无越界，几何与新挂载同输入一致。空页一次后静止，成功追加可续页，重复触底不并发，重试与恢复有效|见 G2|通过|
|A4|多实例和缺失观察 API 的客户端、SSR|A0、B、F；反复挂载、取消、卸载、同屏与不同 root 交叉测试|无跨实例误通知、残留帧和重复解绑，降级可用，根导出不增加内部工具|见 G3|通过|
|A5|四组件优化后，同 A1 环境|B、F；预览切换/缩放/关闭，四向滚动、步进/悬停/离屏/恢复/reset，骨架快速切换与 deep 改文本和主题，万项列表虚拟与小列表全量比较|动画、位置、事件参数和插槽一致，单实例单帧循环，指令卸载恢复定位、aria-busy、隐藏属性与真实节点，给出前后指标|见 G4|通过|
|A6|最新构建，无源码 alias|A0、B；`npm pack --dry-run --ignore-scripts --workspaces=false` 在 P 下执行；以 import/require 和 TypeScript 分别消费四个子入口及根，比较两种 CSS 下的 computed style 与消费包体|文件清单含声明和共享块，旧路径可用，单组件不含无关组件，瀑布流允许懒图依赖，默认插件仍全量，Vue 外置。单列是否做真实 tarball 安装|见 G5|通过|
|A7|每批文档变化后|依次 `pnpm docs:build`、`pnpm docs:preview`，访问 `/sh-design/components/` 下四个对应页面和快速开始页，直刷、站内跳转、返回；固定 360 与 1280 像素宽对照|页面与资源可达，无新增控制台错误，旧示例、明暗主题、卡片边界、预览和滚动一致，离开后资源释放|见 G6|通过|
|A8|每批独立审查，末批完整复跑|检查 `git diff --check`、`git status --short`、`git diff` 和未跟踪新增文件；末批执行 `pnpm lint` 和 A0–A7|差异均有归属，无版本、发布或无关格式化变更，审查阻断项已修复并有复测、复审记录|见 G6|通过|

## 冲突、重评与审查记录

初次规划仅核查文件、命令定义和安装版本。未替执行者运行构建、浏览器、性能或审查。无已确认的计划冲突。状态沿用待办 → 实现中 → 待验 → 通过，证据缺失保留待验。失败退原作者；契约、架构、安全冲突或同一问题两次失败时暂停受影响任务，主控携路径、复现、预期和实际结果交 planner 重评，仅修订相关决策并保留原记录。

|批次|范围|独立验证|审查、返工与残余风险|结论|
|---|---|---|---|---|
|G1|架构与基线|A0、B 双尺寸、F 通过，数据见 tests/README.md。Edge 一次启动崩溃，独立复验通过。复现 loader 回写和 grid 异常。|Sol 独立验证，Astra 审查通过|通过|
|G2|竞态、轮询、分页和布局|A0、B 与 13 项运行时通过。旧包 8 项失败，修复后新增 9 项通过。复审时补充非空空页及 nextTick 反馈测试，均由 4 次降至 1 次。异步业务换源请使用稳定 loader 和 key。文档构建与双尺寸预览可用。|Sol 独立验证，Astra 审查通过|通过|
|G3|公共资源与调度|A0、B、F 通过。恢复高度变化同步更新，补无 RO 窗口重测后 15 项通过。共享观察器验证不同配置、文档、延迟与解绑。单帧和连续动画语义不同，各自调度。|Sol 独立验证，Astra 审查通过|通过|
|G4|四组件优化|A0、21 项与 B 复验通过。修复 KeepAlive 弹层遮挡和同批交叉记录，另验正常速度动画与悬停。五万项重排多轮样本 51.50–75.23 ms，基线 104.39 ms。其余组件按观察器、帧与定时器行为验收，不推算 FPS。|Sol 独立验证，Astra 审查通过|通过|
|G5|按需打包|A0、B、A7 通过。51 个文件的 tarball 经离线安装与严格 TS 验证。首次样式检查超时，完整构建结束后保留 visible 断言复验通过。两种 CSS 均匹配原基线，另用 iframe 逐个对照。gzip 数据见 tests/README.md。|Sol 独立验证，Astra 审查通过|通过|
|G6|综合验收|目录同步、类型、构建、lint、git diff --check、21 项、SSR、Edge、性能、文档构建预览和离线装包通过。四组件根与子路径共八组真实构建通过。未测 Vue 3.2、真机和跨浏览器。文档站有大分块提示。|Sol 独立验证，Astra 审查通过|通过|
