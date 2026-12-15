# sh-design 协作入口

按任务查阅 [原项目手册](agent.md) 对应章节。以当前代码和 package.json 核对版本、命令与目录。先看 git status，保护既有修改。Node ≥22.13，pnpm workspace。只格式化本次文件。

- 组件库在 packages/sh-design，Vue 3、严格 TypeScript、withInstall、--sh- 令牌。检查按需导出与全量注册，保留旧调用。组件改动同步 docs/components，对外能力变化同步 docs/guide/changelog.md。不要手改自动生成的 src/version.ts。
- docs 是 VitePress 站，部署在 /sh-design/。站点专用 Three.js、图表和展示素材留在 docs。浏览器 API 隔离到客户端，路由离开释放资源。
- 显式使用 `$sh-dev` 或要求本项目多 Agent 协作时主控按 [调度技能](.agents/skills/sh-dev/SKILL.md) 派发。普通请求按范围处理，通用 `$dual-dev` 沿用用户技能。只讨论、只审查或只规划时遵守指定边界。
- 按 [验收表](plans/agent-workflow/checks.md) 选检查。提交前执行 pnpm lint、pnpm typecheck、pnpm build。发布检查不含改版本、打标签、提交、推送、部署或发布，这些动作按用户授权执行。不记录凭据。
