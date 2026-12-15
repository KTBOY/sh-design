# sh-ui 双模型协作

从仓库根新开 Codex 会话。输入 `$sh-dev` 加需求即可。模式是自然语言提示，可省略。下列示例是独立请求。

| 模式      | 示例                                                                  | 实施负责人                                                       |
| --------- | --------------------------------------------------------------------- | ---------------------------------------------------------------- |
| quick     | `$sh-dev quick 只改首页一处错字，允许精简`                            | sh-demo 自测，披露省略阶段                                       |
| component | `$sh-dev component 修复 ShLazyImage 快速切源时的过期回调，保持旧插槽` | sh-contract 给兼容清单，frontend-executor 改库，sh-demo 同步示例 |
| docs      | `$sh-dev docs 给骨架屏补一个指令卸载示例`                             | sh-demo                                                          |
| visual    | `$sh-dev visual 调整展示页移动端层级，保留原跳转`                     | ui-engineer 先取基线再实现                                       |
| city      | `$sh-dev city 只诊断产品卡与地标数量不一致，禁止改文件`               | sh-scene，使用 sh-city                                           |
| preflight | `$sh-dev preflight 允许本地构建，检查发版条件，不发布`                | tester 执行检查，sh-contract 查兼容，reviewer 汇总               |
| full      | `$sh-dev full 规划并实现一个支持失败重试的复制组件，给出旧浏览器方案` | 按涉及范围合并上述负责人                                         |

完整开发为 planner → 表内实施 → tester → reviewer。只读诊断交对应专家后停止，只规划仅交 planner。预检默认只核查已有证据，明确要求验证构建时才生成产物。quick 仅适用用户允许精简的低风险单文件改动。涉及公开接口、注册、跨包或多端变更时升级 full。组件和预检读 [sh-package](../../.agents/skills/sh-package/SKILL.md)，场景读 [sh-city](../../.agents/skills/sh-city/SKILL.md)。所有模式遵循[主控流程](../../.agents/skills/sh-dev/SKILL.md)与[验收表](checks.md)。

## 角色与迁移

| 来源            | 模型和推理等级     | 角色                                   |
| --------------- | ------------------ | -------------------------------------- |
| ~/.codex/agents | gpt-6.3-astra high | planner、reviewer                      |
| ~/.codex/agents | gpt-6.2-sol medium | frontend-executor、ui-engineer、tester |
| .codex/agents   | gpt-6.3-astra high | sh-contract                            |
| .codex/agents   | gpt-6.2-sol medium | sh-demo                                |
| .codex/agents   | gpt-6.2-sol high   | sh-scene                               |

项目仅携带后三个角色和项目技能。其他机器另查个人 dual-dev 和前五个角色。在可信仓库运行 `codex debug prompt-input probe`，仅检查所需角色、技能及根规则是否出现，不分享完整提示。角色参数不可用时读取相应 TOML 的 developer_instructions 原文，独立上下文显式传表中模型与等级。若缺文件、模型或派发能力，报告缺口，由可用角色分阶段处理，不宣称独立验证。子角色不再派发。

## 计划与工作量

计划包含背景与非目标、现状与路径证据、架构和模块、文件与依赖、步骤、难点与回退、性能和兼容性、测试与验收、重评记录。按可单独验收的成果拆分，分别估算实现与验证工作，列出假设和阻塞项。下表为示意，真实任务按证据调整。

| 任务 | 负责人            | 前置       | 唯一写入范围                  | 工作量依据             | 验收与状态                          |
| ---- | ----------------- | ---------- | ----------------------------- | ---------------------- | ----------------------------------- |
| T1   | frontend-executor | 旧用法确认 | lazy-image 组件目录           | 中，涉及请求竞态与卸载 | A1 慢 A 后快 B，只显示 B，待办      |
| T2   | sh-demo           | T1         | lazy-image.md 与 changelog.md | 小，复用旧示例         | A2 示例可运行且默认值一致，待办     |
| T3   | tester            | T1、T2     | 无源码写入                    | 中，构建和浏览器复现   | A1、A2 记录环境、实际值与证据，待办 |

小表示单点且已有验证路径，中表示多状态或跨入口，大表示跨包契约或需新验证环境。大项先拆分。汇总按任务数、串行依赖、可并行项与待验项列出。无历史数据时不承诺工时。
