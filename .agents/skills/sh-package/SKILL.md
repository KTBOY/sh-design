---
name: sh-package
description: 开发或审查 sh-design 组件、Vue 插件、类型声明、样式入口和包兼容性时使用。只执行分配范围，不调度或发布。
---

# 从消费者反查组件

1. 从 docs/components/<名称>.md 取一段现有用法，写出变更前后默认值、受控更新、事件参数、插槽作用域、暴露方法和样式覆盖的差异。明确旧用法是否仍可编译和运行。仅审查时报告证据后停止。
2. 依次查 packages/sh-design/src 下 components/<名称>/src、同级组件入口、components/index.ts、index.ts、utils/install.ts。保持 Sh 名称、withInstall、类型再导出与全量注册一致。指令另查 app.directive。检查 peerDependencies 下限，记录只在本地 Vue 版本测过的限制。
3. 按场景验证。懒图切源后旧回调不得覆盖新图；无缝滚动暂停恢复不能叠加帧循环；骨架屏检查组件和指令卸载；瀑布流核对变宽重排、触底去重与空列表。新增组件选择同等具体的失败路径。
4. 对照 [检查表](../../../plans/agent-workflow/checks.md) 同步示例与日志。构建后从仓库根运行 node packages/sh-design/scripts/check-consumer.mjs。新增公共组件时把已核实的注册名加入脚本的兼容清单。变更类型时补充旧消费者编译用例。
