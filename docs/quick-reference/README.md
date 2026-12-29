# LyraStack 技能速查

[返回首页](../../README.md) · [English](./README_EN.md) · [打开在线速查](https://minervaowl7.github.io/lyrastack/) · [离线交互版](./index.html)

在 **按任务找** 里选“读懂项目”或“修复报错”等任务。填入自己的情况，检查下方的提示词，然后点 **复制提示词**，粘贴到 Codex 对话里发送。

不知道技能名？按 `/` 搜“怎么写测试”或“帮我审查代码”。也可以选 **不知道选哪个**，让 Codex 先推荐一个入口。

**离线使用**　在[在线速查](https://minervaowl7.github.io/lyrastack/)的 **安装与帮助** 里点 **下载离线版**，用浏览器打开下载的文件。也可以在 GitHub 打开 [`index.html`](./index.html)，点 **Download raw file**。已有本地仓库时直接打开 `docs/quick-reference/index.html`。无需启动服务或安装依赖。

## 先选一个入口

| 想做什么 | 可以直接发给 Codex 的请求 |
| --- | --- |
| 不知道选什么 | `$poteto-help 我想查清重试为什么重复下单。先帮我拟一句请求，不执行。` |
| 追踪现状 | `$how 只读追踪重试路径，指出订单号在哪一步做去重。` |
| 复现并修复 | `$poteto-mode 下单超时后重试，生成了两笔订单。先复现再修复，验证同一请求只创建一笔订单。` |
| 分工排查 | `$swarm 按模块并行查找触发重试的入口。只读，最后按调用方汇总。` |
| 比较修法 | `$arena 分别试两种去重方案，用同一组并发请求比较结果。` |
| 找反例 | `$interrogate 只在本地审查补丁。复现后报告，不改代码，不外发。` |

`$poteto-mode` 是简写。遇到同名插件时用完整名称，例如 `$lyrastack:poteto-mode`。交互版按 `P` 切换写法，按 `T` 切换主题，按 `?` 看安装步骤。图里的连线是搭配建议。复制不会执行命令。

[![按任务选提示词，填写情况并查看验收方法](./atlas.webp)](https://minervaowl7.github.io/lyrastack/)

<details>
<summary><strong>用好这 12 个任务模板</strong></summary>

- **填入示例** 会演示怎样描述问题。发送前换成你的真实情况。切换任务时会保留本页的输入，刷新后清空。
- **怎样算完成** 列出值得核对的结果。点 **继续追问**，可以复制下一句。
- 星标收藏模板，不保存填入的内容。**最近复制** 在当前标签页会话中保存最近 6 条文本，可随时清空。
- **安装与帮助** 提供给 Codex 的安装请求、手动步骤和术语解释。手机上也能在这里切换简写和全名。

</details>

## 结果不对时，下一句怎么问

| 遇到的情况 | 可以继续问 |
| --- | --- |
| [需求理解偏了](https://poteto.fyi/prompts/have-the-agent-restate-your-goal-in-its-own-words/) | `$in-your-own-words 先复述目标。举一个应该成功和一个应该被拒绝的例子，暂时不要实现。` |
| [只知道改了哪些文件](https://poteto.fyi/articles/the-complete-guide-to-pstack-pt-2/) | `$how 以一次登录为例，从页面提交追到服务端处理，标出权限在哪一步检查。` |
| [只说构建成功](https://poteto.fyi/articles/the-complete-guide-to-pstack-pt-1/) | `$poteto-mode 按我报告问题时的操作重跑，给出预期和实际结果。如果没跑，说明卡在哪一步。` |
| [评审意见太多](https://poteto.fyi/prompts/adversarial-reviews-mostly-waste-tokens-next-to-empirical-and-formal-ver/) | `$interrogate 只在本地复测最可能影响用户的三项。把复现结果和未验证的猜测分开。` |
| [同一个错误反复出现](https://poteto.fyi/prompts/correct-stop-micromanaging-fix-the-environment/) | `$correct 找到一个旧错例，对比修改接口、增加类型约束和补测试的成本。先给建议。` |
| [多个代理同时改一个模块](https://poteto.fyi/interviews/how-a-spacex-ai-engineer-builds-a-team-of-ai-agents/) | `$swarm 先只读列出各自会改的文件，指出冲突点。能拆开的分组，不能拆开的排先后。` |
| [长任务中途失去方向](https://poteto.fyi/high-output-management/#pillar-delegation-variable-inspection) | `$show-me-your-work 按阶段列出已完成的结果、证据位置、仍未验证的假设和下一次检查点。先不启动新任务。` |

以上是适配 LyraStack 的示例。方法参考来自 [poteto.fyi](https://poteto.fyi/) 的[提示词库](https://poteto.fyi/prompts/)、[长文](https://poteto.fyi/articles/)、[访谈](https://poteto.fyi/interviews/)、[管理课](https://poteto.fyi/high-output-management/)和 [pstack 专页](https://poteto.fyi/pstack/)。可从[信源页](https://poteto.fyi/sources/)追溯原始材料。

## 61 个技能

37 个操作技能和 24 个原则技能都需要显式点名。展开分类，点技能名可读仓库内的完整说明。

<details>
<summary><strong>第一次用</strong> · 3</summary>

| 命令 | 什么时候用 |
| --- | --- |
| [`$poteto-mode`](../../skills/poteto-mode/SKILL.md) | 从复现到验收，按任务选工作流程 |
| [`$figure-it-out`](../../skills/figure-it-out/SKILL.md) | 跨模块大改，先排出分阶段验收计划 |
| [`$poteto-help`](../../skills/poteto-help/SKILL.md) | 拿不准用哪个技能，先要一条示例 |

</details>

<details>
<summary><strong>理解代码</strong> · 8</summary>

| 命令 | 什么时候用 |
| --- | --- |
| [`$in-your-own-words`](../../skills/in-your-own-words/SKILL.md) | 动手前，先核对双方理解的目标 |
| [`$sharpen`](../../skills/sharpen/SKILL.md) | 给模糊的提示词补上方法和验收标准 |
| [`$reframe`](../../skills/reframe/SKILL.md) | 说不准问题叫什么，先查术语和实例 |
| [`$how`](../../skills/how/SKILL.md) | 沿一次请求追代码，找出该改哪一层 |
| [`$why`](../../skills/why/SKILL.md) | 查提交和讨论，追溯设计取舍或回归 |
| [`$teach`](../../skills/teach/SKILL.md) | 想学懂一个模块，拿真实例子讲一遍 |
| [`$recall`](../../skills/recall/SKILL.md) | 跨会话找回近期进展，核对现在的状态 |
| [`$bro`](../../skills/bro/SKILL.md) | 上一条回复术语太多，换成大白话 |

</details>

<details>
<summary><strong>设计方案</strong> · 5</summary>

| 命令 | 什么时候用 |
| --- | --- |
| [`$architect`](../../skills/architect/SKILL.md) | 写代码前，先比较两套接口和模块设计 |
| [`$arena`](../../skills/arena/SKILL.md) | 同一道题做几版，选出底稿再整合 |
| [`$statechart`](../../skills/statechart/SKILL.md) | 画出状态变化，或检查证明卡在哪里 |
| [`$typescript-best-practices`](../../skills/typescript-best-practices/SKILL.md) | 收紧类型，防止状态或编号用错 |
| [`$make-bot-ui`](../../skills/make-bot-ui/SKILL.md) | 给已有的 Webhook 做本地按钮面板 |

</details>

<details>
<summary><strong>并行与进度</strong> · 4</summary>

| 命令 | 什么时候用 |
| --- | --- |
| [`$swarm`](../../skills/swarm/SKILL.md) | 把任务拆给多个代理，合并检查结果 |
| [`$show-me-your-work`](../../skills/show-me-your-work/SKILL.md) | 长任务中，留下每次取舍和验证记录 |
| [`$ketchup`](../../skills/ketchup/SKILL.md) | 回到当前对话，看看进展和待定事项 |
| [`$ketchup-video`](../../skills/ketchup-video/SKILL.md) | 把这轮进展做成一段带字幕的短视频 |

</details>

<details>
<summary><strong>验证与审查</strong> · 8</summary>

| 命令 | 什么时候用 |
| --- | --- |
| [`$interrogate`](../../skills/interrogate/SKILL.md) | 审查改动，只保留能独立复现的问题 |
| [`$blast-radius`](../../skills/blast-radius/SKILL.md) | 改动很小，也要查会不会影响其他模块 |
| [`$tdd`](../../skills/tdd/SKILL.md) | 先让回归测试失败，再修复并重跑 |
| [`$benchmark-checklist`](../../skills/benchmark-checklist/SKILL.md) | 发布性能数字前，确认测的是同一件事 |
| [`$create-verification-skill`](../../skills/create-verification-skill/SKILL.md) | 为项目编写能跑通真实操作的验证技能 |
| [`$maintain-verification-skill`](../../skills/maintain-verification-skill/SKILL.md) | 应用改了，核对验证步骤有没有过时 |
| [`$create-formal-verification-skill`](../../skills/create-formal-verification-skill/SKILL.md) | 给难测的关键规则写可重复的形式化检查 |
| [`$maintain-formal-verification-skill`](../../skills/maintain-formal-verification-skill/SKILL.md) | 代码更新后，区分模型过时和真实缺陷 |

</details>

<details>
<summary><strong>整理代码与文档</strong> · 3</summary>

| 命令 | 什么时候用 |
| --- | --- |
| [`$no-comments`](../../skills/no-comments/SKILL.md) | 评审前，找出只把代码再说一遍的注释 |
| [`$unslop`](../../skills/unslop/SKILL.md) | 删掉套话，让文字读起来像人写的 |
| [`$technical-writing`](../../skills/technical-writing/SKILL.md) | 重排技术文档，让读者知道下一步做什么 |

</details>

<details>
<summary><strong>配置与复盘</strong> · 6</summary>

| 命令 | 什么时候用 |
| --- | --- |
| [`$setup-pstack`](../../skills/setup-pstack/SKILL.md) | 先预览角色分工，再决定用哪些模型 |
| [`$setup-benny`](../../skills/setup-benny/SKILL.md) | 启用前，先检查 Benny 缺哪些条件 |
| [`$correct`](../../skills/correct/SKILL.md) | 同一种错又犯了，让代码或检查拦住它 |
| [`$no-prose`](../../skills/no-prose/SKILL.md) | 代理规则太长，查哪些能删、哪些能自动检查 |
| [`$reflect`](../../skills/reflect/SKILL.md) | 复盘这次对话，找出值得修改的技能 |
| [`$automate-me`](../../skills/automate-me/SKILL.md) | 把反复强调的工作习惯整理成个人技能 |

</details>

<details>
<summary><strong>原则技能</strong> · 24</summary>

- [先验证共同假设](../../skills/principle-attack-the-premise/SKILL.md)　`$principle-attack-the-premise`
- [把改动做小](../../skills/principle-laziness-protocol/SKILL.md)　`$principle-laziness-protocol`
- [先定数据结构](../../skills/principle-foundational-thinking/SKILL.md)　`$principle-foundational-thinking`
- [按新需求重新设计](../../skills/principle-redesign-from-first-principles/SKILL.md)　`$principle-redesign-from-first-principles`
- [先删冗余再扩展](../../skills/principle-subtract-before-you-add/SKILL.md)　`$principle-subtract-before-you-add`
- [让代码容易追踪](../../skills/principle-minimize-reader-load/SKILL.md)　`$principle-minimize-reader-load`
- [按迁移目标验收](../../skills/principle-outcome-oriented-execution/SKILL.md)　`$principle-outcome-oriented-execution`
- [优先打磨常用操作](../../skills/principle-experience-first/SKILL.md)　`$principle-experience-first`
- [做几版再选](../../skills/principle-exhaust-the-design-space/SKILL.md)　`$principle-exhaust-the-design-space`
- [让检查可以重跑](../../skills/principle-build-the-lever/SKILL.md)　`$principle-build-the-lever`
- [用数据表达业务规则](../../skills/principle-model-the-domain/SKILL.md)　`$principle-model-the-domain`
- [在输入边界校验](../../skills/principle-boundary-discipline/SKILL.md)　`$principle-boundary-discipline`
- [让类型拦住错误](../../skills/principle-type-system-discipline/SKILL.md)　`$principle-type-system-discipline`
- [重试不重复生效](../../skills/principle-make-operations-idempotent/SKILL.md)　`$principle-make-operations-idempotent`
- [迁完调用方再删旧接口](../../skills/principle-migrate-callers-then-delete-legacy-apis/SKILL.md)　`$principle-migrate-callers-then-delete-legacy-apis`
- [先分开写，再考虑加锁](../../skills/principle-separate-before-serializing-shared-state/SKILL.md)　`$principle-separate-before-serializing-shared-state`
- [用实际结果验收](../../skills/principle-prove-it-works/SKILL.md)　`$principle-prove-it-works`
- [找到最早出错的地方](../../skills/principle-fix-root-causes/SKILL.md)　`$principle-fix-root-causes`
- [每改一步就验证](../../skills/principle-sequence-verifiable-units/SKILL.md)　`$principle-sequence-verifiable-units`
- [测试对外行为](../../skills/principle-test-behavior-not-implementation/SKILL.md)　`$principle-test-behavior-not-implementation`
- [解释数据为什么变了](../../skills/principle-explain-the-number/SKILL.md)　`$principle-explain-the-number`
- [长材料分批读](../../skills/principle-guard-the-context-window/SKILL.md)　`$principle-guard-the-context-window`
- [可逆步骤先推进](../../skills/principle-never-block-on-the-human/SKILL.md)　`$principle-never-block-on-the-human`
- [把反复提醒变成检查](../../skills/principle-encode-lessons-in-structure/SKILL.md)　`$principle-encode-lessons-in-structure`

</details>

## 22 套 Poteto 流程

用 `$poteto-mode` 说明任务和验收标准。Poteto 会选流程。例如 `babysit` 是查看 PR 状态的流程，不能单独当作技能调用。推送、合并或发消息仍需明确授权。

<details>
<summary><strong>按用途查流程原文</strong></summary>

- [只读调查](../../skills/poteto-mode/playbooks/investigation.md) · 想先弄清怎么做、为什么
- [复现并修复缺陷](../../skills/poteto-mode/playbooks/bug-fix.md) · 有明确的异常或错误结果
- [定位并优化性能瓶颈](../../skills/poteto-mode/playbooks/perf-issue.md) · 某个操作明显变慢
- [对运行中的进程采样](../../skills/poteto-mode/playbooks/runtime-forensics.md) · 现场出现卡顿、空转或内存上涨
- [分析已有性能记录](../../skills/poteto-mode/playbooks/trace-forensics.md) · 已经有性能文件或堆快照
- [实现新功能](../../skills/poteto-mode/playbooks/feature.md) · 需要增加一种用户可见的行为
- [保持行为的重构](../../skills/poteto-mode/playbooks/refactoring.md) · 想改结构、命名或重复代码
- [做原型比较方案](../../skills/poteto-mode/playbooks/prototype.md) · 方案看过或跑过才好选
- [逐像素核对界面](../../skills/poteto-mode/playbooks/visual-parity.md) · 迁移后外观必须与原版一致
- [围绕一个指标持续优化](../../skills/poteto-mode/playbooks/hillclimb.md) · 有明确目标，需要多轮尝试
- [对照评测改动效果](../../skills/poteto-mode/playbooks/eval.md) · 想知道新技能或提示词是否更好
- [编写或修改技能](../../skills/poteto-mode/playbooks/authoring-a-skill.md) · 想把常做的事整理成一个技能
- [准备并发起 PR](../../skills/poteto-mode/playbooks/opening-a-pr.md) · 改动已完成，需要交给别人审查
- [检查或跟进 PR](../../skills/poteto-mode/playbooks/babysit.md) · 想知道哪些检查还没过
- [复核合并顺序](../../skills/poteto-mode/playbooks/shipping.md) · 准备合并已通过检查的 PR
- [盘点工作树和模拟器](../../skills/poteto-mode/playbooks/worktree-cleanup.md) · 磁盘空间紧，想找可清理项
- [按验收条件持续推进](../../skills/poteto-mode/playbooks/autonomous-run.md) · 单个任务需要长时间跟进
- [规划多阶段改动](../../skills/poteto-mode/playbooks/multi-phase-plan.md) · 改造跨多个阶段或多个 PR
- [分头推进独立 PR](../../skills/poteto-mode/playbooks/autopilot-full.md) · 有一组互不依赖的改动
- [验证多项改动后交接](../../skills/poteto-mode/playbooks/autopilot-stack.md) · 希望准备好 PR，自己决定何时合并
- [接手上次的任务](../../skills/poteto-mode/playbooks/session-pickup.md) · 换会话或从交接记录继续
- [安全暂停并留交接说明](../../skills/poteto-mode/playbooks/pause-safely.md) · 准备离开或重启，想保留进度

</details>

## 模型通道

在插件根目录运行其中一条，只预览用户层的评审配置。`--live` 会请求真实模型，可能计费。Crew X 通过 MCP 动态绑定，不能从角色名推断实际模型。

```sh
node scripts/check-panel.mjs --only codex
node scripts/check-panel.mjs --only kimi-code
node scripts/check-panel.mjs --only kimi-code-k3.2-flash-max
node scripts/check-panel.mjs --only dsh-crew-x
node scripts/check-panel.mjs --only agy-neon
node scripts/check-panel.mjs --only agy-helium
```

[安装与配置](../lyrastack.md) · [会话与 Hook](../guide/02-poteto-mode.md) · [外部通道及分享范围](../../skills/setup-pstack/references/providers.md) · [模型分工](../../skills/setup-pstack/references/workflows.md)

## 鸣谢与许可

交互版改编自 Pstack 速查。任务选择和提示词预览参考了 [poteto.fyi 的提示词诊所](https://poteto.fyi/#prompt-clinic)，示例按本项目的命令改写。

白龙娘原案来自 ZipZipPipe。横幅与速查插画参考了 [model-muses 收录的成年三视图](https://github.com/saya-ch/model-muses/blob/3d973cea6ec6221c7a65db366e46e8bec633b12f/原画/画廊/设定/gpt-white-dragon-adult.jpg)和 [lmy414 的表情稿](https://github.com/lmy414/ai-chan-sheets/blob/43df3e7915423d8192678c9076ba55a64f80d0fa/设定图/02_GPT娘_白龙娘/便于查看/横版完整设定图_02_表情_查看用.jpg)。鲸鱼娘原型“溟月”由上善无形创作，DeepSeek 女仆二设由 ZipZipPipe 创作。角色二创插画遵循 [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/)，原画权利归各自作者。[完整鸣谢与素材出处](../../README.md#鸣谢)

项目采用 [MITNC-1.0](../../LICENSE-LYRASTACK)，保留 [pstack 的 MIT 声明](../../LICENSE)。
