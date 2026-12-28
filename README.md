<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./assets/hero-dark.svg">
  <source media="(prefers-color-scheme: light)" srcset="./assets/hero-light.svg">
  <img alt="LyraStack — Codex-Native pstack Multi-Model Harness" src="./assets/hero-dark.svg" width="100%">
</picture>

<br/>

<img src="./assets/lyrastack-banner.jpg" alt="LyraStack: pstack x Codex — ChatGPT 龙娘、Kimi 娘、DeepSeek 大肥鱼与 Gemini 娘一键连通全家桶 Harness" width="100%" />

<p>
  <strong>Codex 原生改编版 <code>pstack</code>：61 个显式工程技能、23 套 Poteto 工作流与 17 席多模型 Harness，装进一个受权可控的插件。</strong>
</p>

<p>
  <a href="./.codex-plugin/plugin.json"><img src="https://img.shields.io/badge/LyraStack-v0.1.3-ffd43b?style=flat-square&labelColor=0f172a" alt="Version v0.1.3"></a>
  <a href="./UPSTREAM.md"><img src="https://img.shields.io/badge/pstack-0.15.51-22d3ee?style=flat-square&labelColor=0f172a" alt="Upstream pstack 0.15.51"></a>
  <a href="./skills/"><img src="https://img.shields.io/badge/Skills-61%20%C2%B7%2023%20Playbooks-2dd4bf?style=flat-square&labelColor=0f172a" alt="61 Skills and 23 Playbooks"></a>
  <a href="./scripts/routes.mjs"><img src="https://img.shields.io/badge/Roles-17%20(4%20Panels)-a855f7?style=flat-square&labelColor=0f172a" alt="17 Workflow Roles"></a>
  <a href="./package.json"><img src="https://img.shields.io/badge/Codex-Node%20%E2%89%A522.18-38bdf8?style=flat-square&labelColor=0f172a" alt="Runtime Codex CLI and Node 22.18+"></a>
  <a href="./LICENSE-LYRASTACK"><img src="https://img.shields.io/badge/License-MITNC--1.0%20%2B%20MIT-f59e0b?style=flat-square&labelColor=0f172a" alt="License MITNC-1.0 and Upstream MIT"></a>
</p>

<p>
  <strong>简体中文</strong> ·
  <a href="./README_EN.md">English</a> ·
  <a href="./docs/lyrastack.md">中文设置手册</a> ·
  <a href="./docs/guide/README.md">10 讲实战教程</a> ·
  <a href="./docs/codex-adaptation.md">Codex 适配契约</a>
</p>

<p>
  <a href="#极速上手">极速上手</a> ·
  <a href="#模型娘--harness-路由图鉴">模型娘图鉴</a> ·
  <a href="#多模型-harness-架构与自检">多模型架构</a> ·
  <a href="#核心玩法拆解">核心玩法</a> ·
  <a href="#相较上游-pstack-的改造">上游差异</a> ·
  <a href="#配置与开发验证">配置与验证</a> ·
  <a href="#鸣谢">鸣谢</a> ·
  <a href="#许可证">许可证</a>
</p>

</div>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./assets/divider-dark.svg">
  <source media="(prefers-color-scheme: light)" srcset="./assets/divider-light.svg">
  <img alt="" src="./assets/divider-dark.svg" width="100%">
</picture>

## 为什么折腾 LyraStack

单模型写代码很容易陷入“自审自夸”：同一个模型写完补丁，再让它自己做代码审查，盲区高度重合。上游 [`pstack`](https://github.com/cursor/plugins/tree/main/pstack) 用一套工程纪律（先复现、再定边界、独立核验、删掉废话代码）解决了“AI 写出一堆看似能跑的垃圾代码”的问题，但原版绑定了原宿主的插件清单、命令前缀与运行时假设。

**LyraStack** 把 `pstack 0.15.51`（643 个上游锁定文件）重写为 Codex 原生插件，并在此基础上接通了 4 条本地可控的 Harness 通道：

- **显式触发，拒绝越权**：全部 61 个技能设置 `allow_implicit_invocation: false`，必须用 `$skill-name` 显式点名；父代理始终掌握唯一写入、提交与外发权限。
- **17 席角色路由**：把单人执行（13 个单席角色）与多模型面板（`architect runners`、`arena runners`、`arena cross-judge pool`、`interrogate reviewers`）分离，按用户层与项目层分层覆盖。
- **跨家族对抗与复跑实锤**：让 Codex 白龙娘、DSH Crew X 大肥鱼、Kimi Code 与 Antigravity 各自在隔离快照或只读 MCP 里提出方案与复现脚本，最终由父代理独立复跑裁决。
- **只看实证，不猜模型**：模型列表、推理档位与跨家族评委均以运行时证据为准；缺证据或少通道时显式披露缺口，不静默降级。

---

## 极速上手

提供两种打开方式：直接扔给 Codex 自己装，或者手动敲 3 条命令。

### 方式 A：For Codex / LLM Agents（复制发给你的 Agent）

把下面这段提示词直接发给 Codex，让它读文档并完成安装与只读核验（不会擅自触发付费外调或覆盖已有代理档案）：

```text
请先阅读本仓库的 README.md、docs/lyrastack.md 与 docs/guide/01-setup.md，然后按以下受权范围帮我安装 LyraStack 插件：
1. 执行 `codex plugin marketplace add https://github.com/Minervaowl7/lyrastack`（若我已在本地检出仓库，则改用仓库绝对路径）。
2. 执行 `codex plugin add lyrastack@lyrastack-local`，并用 `codex plugin list --json` 核对安装结果。
3. 执行只读预览 `node scripts/routes.mjs preview --preset portable` 与 `node scripts/check-panel.mjs`（严禁加 `--live`，也不要覆盖我的 `~/.codex/agents/` 或 `~/.lyrastack/config.json`）。
4. 告诉我安装路径、下一步在新任务里运行 `$lyrastack:setup-pstack` 的选项，以及需要手动确认的 Hook 信任提示。
```

### 方式 B：For Humans（3 步跑通）

**第 1 步：添加本地/远程仓库市场并安装插件**

```bash
codex plugin marketplace add https://github.com/Minervaowl7/lyrastack
codex plugin add lyrastack@lyrastack-local
codex plugin list --json
```

> 本地开发检出时，把 GitHub URL 换成你的仓库绝对路径（PowerShell 可直接传 `"$PWD"`）。若日常环境同时装过旧版 `pstack`，先在插件管理页停用旧版，避免钩子和简写撞车。

**第 2 步：新开一个 Codex 任务，配置 17 席工作流路由**

安装完成后**必须新开任务**让 Codex 重新加载技能目录，然后输入：

```text
$lyrastack:setup-pstack
```

按引导选择预设（`portable` / `native` / `agystack`）、强模型与快模型，以及推理预算（`small` → `unlimited`）。两个可选命名代理档案（`lyrastack-poteto-agent`、`lyrastack-comment-sicko`）与工作流配置独立保存，首次使用不强制安装。

**第 3 步：直接丢一个有边界的真实任务给 `$poteto-mode`**

```text
$poteto-mode 这个重试逻辑会写出重复记录。先复现问题，定位根因后再修，并验证修复前后行为。
```

> [!TIP]
> **怎么确认 Poteto Mode 跨轮次挂稳了？**
> 全部 61 个技能都是显式调用（`$skill-name`），聊到“poteto mode”或贴示例都不会误触发。受信任的会话钩子生效后，激活轮次会返回 `Poteto sticky receipt`，后续轮次自动续接；若未完成 Hook 信任，仍对当前轮次生效并如实报告 `current-turn-only`。随时单独发送 `disable $poteto-mode` 即可关闭本会话状态。

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./assets/divider-dark.svg">
  <source media="(prefers-color-scheme: light)" srcset="./assets/divider-light.svg">
  <img alt="" src="./assets/divider-dark.svg" width="100%">
</picture>

## 模型娘 × Harness 路由图鉴

横幅里那四根发光的 Harness 线缆不是画着玩的，每一条都对应仓库里真实可跑的驱动脚本、隔离边界与面板席位。

<table>
  <thead>
    <tr>
      <th align="center" width="96">头像</th>
      <th align="left" width="185">角色与口头禅</th>
      <th align="left" width="230">真实 Harness 与绑定模型</th>
      <th align="left" width="215">分配席位与隔离方式</th>
      <th align="left" width="250">常用触发 / 探针命令</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td align="center">
        <img src="./assets/avatars/dragon-chatgpt.png" width="76" height="76" alt="ChatGPT 白龙娘" />
      </td>
      <td>
        <strong>ChatGPT 白龙娘</strong><br/>
        <sub>青绿线缆 · 稳定主力</sub><br/><br/>
        <em>「Harness plugged in! Let's code!」</em>
      </td>
      <td>
        <strong>Codex Native</strong> (<code>codex</code>)<br/>
        • 强/快双档：<code>deep</code> / <code>strong</code> / <code>quick</code> / <code>fast</code><br/>
        • 可选档案：<code>lyrastack-poteto-agent</code>、<code>lyrastack-comment-sicko</code>
      </td>
      <td>
        • 承担全部 <strong>13 个单席角色</strong> 与 <strong>4 组面板</strong> 原生席位<br/>
        • 独占文件路径或独立 Git worktree；缺安全隔离时自动串行
      </td>
      <td>
        <code>$poteto-mode</code><br/>
        <code>$architect</code> · <code>$tdd</code><br/>
        <code>node scripts/check-panel.mjs --live --only codex</code>
      </td>
    </tr>
    <tr>
      <td align="center">
        <img src="./assets/avatars/kimi-flute.png" width="76" height="76" alt="Kimi 娘" />
      </td>
      <td>
        <strong>Kimi 娘</strong><br/>
        <sub>月光金线缆 · 长文本狂魔</sub><br/><br/>
        <em>「长文本就绪，看我的！」</em>
      </td>
      <td>
        <strong>Kimi Code CLI</strong><br/>
        • <code>kimi-code</code> → <code>kimi-code/k3.1-pro</code><br/>
        • <code>kimi-code-k3.2-flash-max</code> → <code>kimi-code/k3.2-flash</code> (<code>effort: max</code>)
      </td>
      <td>
        • 面板：<code>arena runners</code>、<code>arena cross-judge pool</code>、<code>interrogate reviewers</code><br/>
        • <code>scripts/kimi.mjs</code> 克隆临时 detached HEAD 并删掉 <code>origin</code>，仅收文本提案
      </td>
      <td>
        <code>$arena</code> · <code>$interrogate</code><br/>
        <code>node scripts/check-panel.mjs --live --only kimi-code</code><br/>
        <code>--only kimi-code-k3.2-flash-max</code>
      </td>
    </tr>
    <tr>
      <td align="center">
        <img src="./assets/avatars/whale-deepseek.png" width="76" height="76" alt="DeepSeek 大肥鱼" />
      </td>
      <td>
        <strong>DeepSeek 大肥鱼</strong><br/>
        <sub>深海蓝线缆 · 顿顿吃白饭</sub><br/><br/>
        <em>「等我吃完这碗白饭！」</em>
      </td>
      <td>
        <strong>DSH Crew X MCP</strong> (<code>dsh-crew-x</code>)<br/>
        • 复用 MCP 注册的只读绑定（<code>pro</code> / <code>flash</code> 由 Crew <code>allowed_bindings</code> 校验）<br/>
        • 嘴上摸鱼，真写复现脚本绝不含糊
      </td>
      <td>
        • 面板：<strong><code>arena cross-judge pool</code> 顺位 #1</strong>、<code>interrogate reviewers</code><br/>
        • <code>DSH_CREW_MAX_PERMISSION=read-only</code>、<code>on_approval: "abort"</code>、<code>dsh-watch.mjs</code> 异步守望
      </td>
      <td>
        <code>node scripts/crew.mjs --repo &lt;dir&gt;</code><br/>
        <code>node scripts/check-panel.mjs --live --only dsh-crew-x --start-desktop</code>
      </td>
    </tr>
    <tr>
      <td align="center">
        <img src="./assets/avatars/gemini-star.png" width="76" height="76" alt="Gemini 娘" />
      </td>
      <td>
        <strong>Gemini 娘</strong><br/>
        <sub>星云紫线缆 · 多模态星光</sub><br/><br/>
        <em>「多模态连通！」</em>
      </td>
      <td>
        <strong>Antigravity CLI</strong> (<code>agy</code>)<br/>
        • <code>agy-neon</code> → <code>gemini-4-neon-high</code> (<code>high</code>)<br/>
        • <code>agy-helium</code> → <code>gemini-helium-medium</code> (<code>medium</code>)
      </td>
      <td>
        • 面板：<code>arena runners</code>、<code>arena cross-judge pool</code>、<code>interrogate reviewers</code><br/>
        • <code>scripts/panel-cli.mjs</code> 使用 <code>--mode plan --disable-slash-commands</code> + 独立快照
      </td>
      <td>
        <code>agy models</code>（核对目录）<br/>
        <code>node scripts/check-panel.mjs --live --only agy-neon</code><br/>
        <code>--only agy-helium</code>
      </td>
    </tr>
  </tbody>
</table>

> **边界说明与扩展位**：外部通道只能进入 4 组多模型面板，永远不会被直接派发到主工作区写代码；项目级配置也无法替用户授予外发权限。`scripts/routes.mjs` 与 `scripts/panel-cli.mjs` 的席位表保持集中声明，后续扩展其他受信任 CLI/MCP 通道只需补充对应驱动与实证校验。

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./assets/divider-dark.svg">
  <source media="(prefers-color-scheme: light)" srcset="./assets/divider-light.svg">
  <img alt="" src="./assets/divider-dark.svg" width="100%">
</picture>

## 多模型 Harness 架构与自检

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./assets/harness-topology-dark.svg">
  <source media="(prefers-color-scheme: light)" srcset="./assets/harness-topology-light.svg">
  <img alt="LyraStack 多模型受权调度与验证拓扑" src="./assets/harness-topology-dark.svg" width="100%">
</picture>

### 三档预设与推理预算

`scripts/routes.mjs` 将 17 个工作流角色统一编排，支持 `portable`、`native`、`agystack` 三档预设与四档推理预算（`small: medium` / `medium: high` / `large: xhigh` / `unlimited: max`，常规任务下调一档、探索类下调两档，最低不低于 `medium`）：

| 预设 | 原生模型席位 | 外部面板席位 | 适用场景 |
| --- | --- | --- | --- |
| **`portable`** | 全部 `inherit-parent` | 无（评委池无合格跨家族席位） | 无模型目录、离线环境、零配置即用 |
| **`native`** | 用户从宿主目录选定的强、快模型 | 无 | 只用 Codex 原生模型，按任务区分算力档位 |
| **`agystack`** | 强、快原生分工 | `dsh-crew-x`、`kimi-code`、`kimi-code-k3.2-flash-max`、`agy-neon`、`agy-helium` | 多模型竞技场、跨家族评委与对抗审查全家桶 |

<details>
<summary><strong>展开查看全部 17 个工作流角色映射（以 <code>agystack</code> + <code>large</code> 预算为例）</strong></summary>

| 类别 | 角色键（<code>scripts/routes.mjs</code>） | <code>agystack</code> 预设席位 |
| --- | --- | --- |
| 单席 | `feature, refactoring`、`bug-fix` | 强模型 `high` |
| 单席 | `perf-issue`、`hillclimb`、`hardest tasks` | 强模型 `xhigh` |
| 单席 | `judgment and prose`、`how explainer`、`why synthesizer` | 强模型 `high` |
| 单席 | `reflect judgment, divergent, synthesizer` | 强模型 `high` |
| 单席 | `how explorer`、`why investigators`、`reflect tooling`、`swarm workers` | 快模型 `medium` |
| 面板 | `architect runners` | 强 `xhigh`、强 `high`、快 `high`、快 `medium` |
| 面板 | `arena runners` | 强 `xhigh`、强 `high`、快 `high`、`kimi-code`、`kimi-code-k3.2-flash-max`、`agy-neon`、`agy-helium` |
| 面板 | `arena cross-judge pool` | `dsh-crew-x`、`kimi-code`、`kimi-code-k3.2-flash-max`、`agy-neon`、`agy-helium`、强 `xhigh`、快 `high` |
| 面板 | `interrogate reviewers` | 强 `xhigh`、快 `high`、`dsh-crew-x`、`kimi-code`、`kimi-code-k3.2-flash-max`、`agy-neon`、`agy-helium` |

> **跨家族评委规则**：`arena cross-judge pool` 按顺序**只选 1 名**可确认与父代理不同家族的评委。`inherit-parent` 与缺少家族证据的席位会被跳过，绝不根据模型名称字符串猜测家族；若父代理家族不可见，则跳过独立评委并如实披露缺口。

</details>

### 一键多模型连通性自检与计时回执

在插件根目录运行 `node scripts/check-panel.mjs` 会先预览用户层配置好的 `interrogate reviewers`（不发请求、不计费）。确认授权后加上 `--live`，脚本会为每个席位创建独立临时 Git 仓库，并发投递同一条合成区间边界题（`x > 2 && x <= 5` 对 `[2, 5)` 的两个错误整数输入，期望严格输出 `[2, 5]`），以单调时钟记录 `durationMs`、`reportedModel` 与 `status`：

```bash
# 1. 只预览用户层已配置的审查席位（零调用）
node scripts/check-panel.mjs

# 2. 并发实测全部席位（上限 16 席，可能产生真实调用费用）
node scripts/check-panel.mjs --live

# 3. 单独验收大肥鱼，并在 Windows 桌面端未启动且允许自启时拉起 DeepSeek Harness（最多等待 45s）
node scripts/check-panel.mjs --live --only dsh-crew-x --start-desktop
```

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./assets/terminal-demo-dark.svg">
  <source media="(prefers-color-scheme: light)" srcset="./assets/terminal-demo-light.svg">
  <img alt="模拟运行态展示：LyraStack 插件安装与 check-panel.mjs 结构化回执" src="./assets/terminal-demo-dark.svg" width="100%">
</picture>

> 上图为**模拟运行态示意图**，命令与字段结构严格对应 [`scripts/check-panel.mjs`](./scripts/check-panel.mjs)（`provider`、`model`、`effort`、`reportedModel`、`hubBefore`/`hubAfter`、`durationMs`、`status`、`code`），真实耗时取决于本地模型响应。退出码：`0` 预览完成或全部通过，`1` 至少一席失败，`2` 参数或配置不可用。如需在本机录制真实终端动图，仓库已提供可直接渲染的 Charm VHS 脚本：[`assets/demo.tape`](./assets/demo.tape)（运行 `vhs assets/demo.tape`）。

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./assets/divider-dark.svg">
  <source media="(prefers-color-scheme: light)" srcset="./assets/divider-light.svg">
  <img alt="" src="./assets/divider-dark.svg" width="100%">
</picture>

## 核心玩法拆解

### 1. Poteto Mode：用 23 套 Playbook 管住整条工程链路

把一个带清晰验收标准的任务交给 `$poteto-mode`，它会先匹配 23 套内置 Playbook 中的一套，把步骤锁定成清单并按需调用窄技能，而不是一上来就盲改文件。

- **多轮次会话续接**：由 [`hooks/hooks.json`](./hooks/hooks.json) 注册的 `SessionStart`、`UserPromptSubmit`、`SessionEnd`、`SubagentStart` 四个钩子管理，状态按会话与项目哈希隔离并带 TTL 过期清理。
- **不冒充专用代理**：`SubagentStart` 仅匹配精确的 `^lyrastack-poteto-agent$`；未安装自定义档案时，由父代理显式附带便携提示词 [`poteto-agent-prompt.md`](./skills/poteto-mode/references/poteto-agent-prompt.md)。
- **写操作必须先证隔离**：并行写代码前必须具备独占路径、独立 Git worktree 或独立输出目录之一，否则拒绝并发并降级串行。

### 2. `$arena` 竞技场 + `$interrogate` 实锤对抗审查

- **`$arena`（竞标 + 跨家族裁判 + 嫁接）**：同时向 `arena runners` 派发多份隔离候选，每个候选必须附带被否决方案的理由；随后由 `arena cross-judge pool` 选出 1 名异家族评委与父代理共同按细则打分，选定底座后手工嫁接落选者的亮点并验证。
- **`$interrogate`（只认复跑实锤，拒绝纸面挑刺）**：各路审查席位必须给出可执行复现命令与真实失败输出；风格吐槽、未跑过的猜测一律丢弃。外部席位仅返回文本提案，由父代理在本地隔离环境亲自复跑确认，才算有效缺陷。

### 3. 61 个显式技能与 23 套 Playbook 速查图鉴

全部技能均以 `$name` 显式调用，分为 6 大类工作流技能（37 个）与 24 条工程原则技能（共 61 个）：

| 分组 | 核心技能 | 典型用途 |
| --- | --- | --- |
| **主入口与导航** | [`$poteto-mode`](./skills/poteto-mode/SKILL.md) · [`$poteto-help`](./skills/poteto-help/SKILL.md) · [`$figure-it-out`](./skills/figure-it-out/SKILL.md) | 路由 23 套 Playbook；只出提示词不开工；为复杂迁移定制可审计流程 |
| **代码考古与问题重塑** | [`$how`](./skills/how/SKILL.md) · [`$why`](./skills/why/SKILL.md) · [`$recall`](./skills/recall/SKILL.md) · [`$reframe`](./skills/reframe/SKILL.md) · [`$teach`](./skills/teach/SKILL.md) · [`$ketchup`](./skills/ketchup/SKILL.md) · [`$ketchup-video`](./skills/ketchup-video/SKILL.md) | 梳理运行链路与历史决策；重建上下文；用专业术语重构问题；生成带字幕回顾视频 |
| **设计与多模型竞标** | [`$architect`](./skills/architect/SKILL.md) · [`$arena`](./skills/arena/SKILL.md) · [`$swarm`](./skills/swarm/SKILL.md) · [`$blast-radius`](./skills/blast-radius/SKILL.md) | 写代码前定型接口与边界；多候选竞技嫁接；分片并行探索；评估影响面并跑代码证伪 |
| **实现、测试与去废话** | [`$tdd`](./skills/tdd/SKILL.md) · [`$no-comments`](./skills/no-comments/SKILL.md) · [`$no-prose`](./skills/no-prose/SKILL.md) · [`$unslop`](./skills/unslop/SKILL.md) · [`$technical-writing`](./skills/technical-writing/SKILL.md) · [`$typescript-best-practices`](./skills/typescript-best-practices/SKILL.md) · [`$bro`](./skills/bro/SKILL.md) · [`$in-your-own-words`](./skills/in-your-own-words/SKILL.md) · [`$sharpen`](./skills/sharpen/SKILL.md) | 红绿重构；清理多余注释与 AI 腔；把重复文档规矩转成代码校验；打磨提示词 |
| **对抗审查与形式化验证** | [`$interrogate`](./skills/interrogate/SKILL.md) · [`$benchmark-checklist`](./skills/benchmark-checklist/SKILL.md) · [`$statechart`](./skills/statechart/SKILL.md) · [`$create-verification-skill`](./skills/create-verification-skill/SKILL.md) · [`$maintain-verification-skill`](./skills/maintain-verification-skill/SKILL.md) · [`$create-formal-verification-skill`](./skills/create-formal-verification-skill/SKILL.md) · [`$maintain-formal-verification-skill`](./skills/maintain-formal-verification-skill/SKILL.md) | 多模型复现审查；基准核查；TLA+ 状态机与 Lean 4 证明可视化；生成并维护项目验证技能 |
| **配置、复盘与自动化** | [`$setup-pstack`](./skills/setup-pstack/SKILL.md) · [`$setup-benny`](./skills/setup-benny/SKILL.md) · [`$correct`](./skills/correct/SKILL.md) · [`$reflect`](./skills/reflect/SKILL.md) · [`$automate-me`](./skills/automate-me/SKILL.md) · [`$show-me-your-work`](./skills/show-me-your-work/SKILL.md) · [`$make-bot-ui`](./skills/make-bot-ui/SKILL.md) | 17 席配置与代理管理；休眠态 Benny 轮询包；把反复踩坑固化为约束；`decisions.tsv` 决策轨迹 |

<details>
<summary><strong>展开查看全部 24 条工程原则技能与 23 套 Poteto Playbooks</strong></summary>

#### 24 条工程原则技能（`skills/principle-*`）

| 分类 | 技能 |
| --- | --- |
| **核心思维** | [`$principle-attack-the-premise`](./skills/principle-attack-the-premise/SKILL.md) · [`$principle-laziness-protocol`](./skills/principle-laziness-protocol/SKILL.md) · [`$principle-foundational-thinking`](./skills/principle-foundational-thinking/SKILL.md) · [`$principle-redesign-from-first-principles`](./skills/principle-redesign-from-first-principles/SKILL.md) · [`$principle-subtract-before-you-add`](./skills/principle-subtract-before-you-add/SKILL.md) · [`$principle-minimize-reader-load`](./skills/principle-minimize-reader-load/SKILL.md) · [`$principle-outcome-oriented-execution`](./skills/principle-outcome-oriented-execution/SKILL.md) · [`$principle-experience-first`](./skills/principle-experience-first/SKILL.md) · [`$principle-exhaust-the-design-space`](./skills/principle-exhaust-the-design-space/SKILL.md) · [`$principle-build-the-lever`](./skills/principle-build-the-lever/SKILL.md) |
| **架构纪律** | [`$principle-model-the-domain`](./skills/principle-model-the-domain/SKILL.md) · [`$principle-boundary-discipline`](./skills/principle-boundary-discipline/SKILL.md) · [`$principle-type-system-discipline`](./skills/principle-type-system-discipline/SKILL.md) · [`$principle-make-operations-idempotent`](./skills/principle-make-operations-idempotent/SKILL.md) · [`$principle-migrate-callers-delete-legacy-apis`](./skills/principle-migrate-callers-then-delete-legacy-apis/SKILL.md)（64 字符规范化别名） · [`$principle-separate-shared-state`](./skills/principle-separate-before-serializing-shared-state/SKILL.md)（64 字符规范化别名） |
| **验证与协作** | [`$principle-prove-it-works`](./skills/principle-prove-it-works/SKILL.md) · [`$principle-fix-root-causes`](./skills/principle-fix-root-causes/SKILL.md) · [`$principle-sequence-verifiable-units`](./skills/principle-sequence-verifiable-units/SKILL.md) · [`$principle-test-behavior-not-implementation`](./skills/principle-test-behavior-not-implementation/SKILL.md) · [`$principle-explain-the-number`](./skills/principle-explain-the-number/SKILL.md) · [`$principle-guard-the-context-window`](./skills/principle-guard-the-context-window/SKILL.md) · [`$principle-never-block-on-the-human`](./skills/principle-never-block-on-the-human/SKILL.md) · [`$principle-encode-lessons-in-structure`](./skills/principle-encode-lessons-in-structure/SKILL.md) |

#### 23 套 Poteto Playbooks（`skills/poteto-mode/playbooks/`）

- **开发与重构**：[`feature`](./skills/poteto-mode/playbooks/feature.md) · [`bug-fix`](./skills/poteto-mode/playbooks/bug-fix.md) · [`refactoring`](./skills/poteto-mode/playbooks/refactoring.md) · [`prototype`](./skills/poteto-mode/playbooks/prototype.md) · [`visual-parity`](./skills/poteto-mode/playbooks/visual-parity.md) · [`multi-phase-plan`](./skills/poteto-mode/playbooks/multi-phase-plan.md)
- **性能与取证**：[`investigation`](./skills/poteto-mode/playbooks/investigation.md) · [`perf-issue`](./skills/poteto-mode/playbooks/perf-issue.md) · [`hillclimb`](./skills/poteto-mode/playbooks/hillclimb.md) · [`runtime-forensics`](./skills/poteto-mode/playbooks/runtime-forensics.md) · [`trace-forensics`](./skills/poteto-mode/playbooks/trace-forensics.md)
- **自治编排与交付**：[`autonomous-run`](./skills/poteto-mode/playbooks/autonomous-run.md) · [`orchestrate`](./skills/poteto-mode/playbooks/orchestrate.md) · [`autopilot-full`](./skills/poteto-mode/playbooks/autopilot-full.md) · [`autopilot-stack`](./skills/poteto-mode/playbooks/autopilot-stack.md) · [`babysit`](./skills/poteto-mode/playbooks/babysit.md) · [`shipping`](./skills/poteto-mode/playbooks/shipping.md) · [`opening-a-pr`](./skills/poteto-mode/playbooks/opening-a-pr.md)
- **技能研发与会话维护**：[`authoring-a-skill`](./skills/poteto-mode/playbooks/authoring-a-skill.md) · [`eval`](./skills/poteto-mode/playbooks/eval.md) · [`session-pickup`](./skills/poteto-mode/playbooks/session-pickup.md) · [`pause-safely`](./skills/poteto-mode/playbooks/pause-safely.md) · [`worktree-cleanup`](./skills/poteto-mode/playbooks/worktree-cleanup.md)

</details>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./assets/divider-dark.svg">
  <source media="(prefers-color-scheme: light)" srcset="./assets/divider-light.svg">
  <img alt="" src="./assets/divider-dark.svg" width="100%">
</picture>

## 相较上游 `pstack` 的改造

LyraStack 追踪上游 `pstack 0.15.51`（commit `a19705b9`），并用 [`upstream.lock.json`](./upstream.lock.json) 与 [`compatibility/report.md`](./compatibility/report.md) 锁定全部 643 个上游文件的 SHA-256 处置记录：

| 维度 | 上游 `pstack` (`0.15.51`) | LyraStack (`0.1.3`) |
| --- | --- | --- |
| **宿主与清单** | 面向原宿主清单与隐式触发假设 | Codex 原生 `.codex-plugin/plugin.json` + `.agents/plugins/marketplace.json`，全部 61 个技能显式触发（`CODEX`-only） |
| **命名空间容量** | 60 个技能，无 64 字符约束 | 61 个技能（含 Codex 专属 `$setup-benny`）；两条超长原则做确定性短别名映射，零丢弃 |
| **多模型调度** | 偏单宿主模型选择 | 新增 `scripts/routes.mjs`（17 席分层路由）、`crew.mjs`/`crew-check.mjs`（DSH Crew X MCP）、`kimi.mjs` & `panel-cli.mjs`（Kimi Code & Antigravity 独立快照） |
| **连通性与实证** | 缺少统一面板自检 | 新增 `scripts/check-panel.mjs`，并发实测最多 16 席并输出单调计时与 `reportedModel` 回执 |
| **编排机制** | 依赖旧 `orch` CLI 与队列库 | 移除 `orch` CLI，改由 [`orchestrate.md`](./skills/poteto-mode/playbooks/orchestrate.md) 协调代理与可验证隔离车道完成 |
| **Windows 钩子与指纹** | Unix 风格脚本假设 | 原生 PowerShell `commandWindows` 钩子与 10–14 阶段退出码；`watch-pr` 依赖外置缓存至 `${XDG_CACHE_HOME:-$HOME/.cache}/lyrastack/poteto-mode-tools/`，不破坏插件目录指纹 |
| **Benny 自动化** | 事件驱动假设 | 改为有界轮询（`pstack-benny-triage`、`pstack-benny-reproduce`），默认 `PAUSED`，须通过 6 项金丝雀验收且单独授权后方可启用 |

> [!WARNING]
> **切勿在已安装的 Codex 插件缓存目录里手动执行 `bun install` 或 `npm install`！**
> 生成的 `node_modules` 符号链接会导致 Codex 拒绝计算插件指纹并直接跳过全部钩子（`watch-pr` 已把运行时依赖隔离在 `${XDG_CACHE_HOME:-$HOME/.cache}/lyrastack/poteto-mode-tools/` 下原子发布）。如曾误操作，请通过 Codex 重新安装插件并在钩子信任流里重新确认。

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./assets/divider-dark.svg">
  <source media="(prefers-color-scheme: light)" srcset="./assets/divider-light.svg">
  <img alt="" src="./assets/divider-dark.svg" width="100%">
</picture>

## 配置与开发验证

<details>
<summary><strong>1. 用户层与项目层补丁配置（<code>scripts/routes.mjs</code>）</strong></summary>

`~/.lyrastack/config.json` 保存用户默认配置，项目根目录 `.lyrastack/config.json` 按角色覆盖用户层（数组整体替换，`null` 表示删除本层覆盖）。写入时使用同目录临时文件 + 排他锁，并拒绝符号链接重定向：

```json
{
  "version": 1,
  "roles": {
    "how explorer": "inherit-parent",
    "bug-fix": null,
    "interrogate reviewers": ["inherit-parent", "dsh-crew-x", "kimi-code"]
  }
}
```

```bash
node scripts/routes.mjs show --project-root <repo>
node scripts/routes.mjs preview --preset portable
node scripts/routes.mjs apply --scope project --project-root <repo> --file <patch.json>
node scripts/routes.mjs resolve --role "how explorer" --project-root <repo>
```

外部通道接入细则见：[`skills/setup-pstack/references/workflows.md`](./skills/setup-pstack/references/workflows.md)、[`skills/setup-pstack/references/providers.md`](./skills/setup-pstack/references/providers.md) 与 [`skills/setup-pstack/references/crew.md`](./skills/setup-pstack/references/crew.md)。

</details>

<details>
<summary><strong>2. 可选命名代理档案与 DSH Crew X 注册</strong></summary>

不装自定义代理档案也能用全部技能；如需在 `.codex/agents/` 或 `~/.codex/agents/` 安装 `lyrastack-poteto-agent` 与 `lyrastack-comment-sicko`，运行 `$setup-pstack`（底层脚本 `skills/setup-pstack/scripts/manage-agents.mjs`）。安装器会记录 SHA-256 收据，拒绝覆盖他人文件；若当前无法获取宿主模型目录，则自动留空 TOML 模型字段并记录 `unverified-inheritance`。

接入 **DSH Crew X** 只读 MCP（替换为你本机的绝对路径）：

```bash
codex mcp add dsh-crew --env DSH_CREW_MAX_PERMISSION=read-only -- node "/path/to/dsh-crew-x/lib/server.mjs"
```

</details>

<details>
<summary><strong>3. 本地开发、测试与插件更新/卸载</strong></summary>

以下命令仅适用于独立的开发检出目录（要求 Node.js `>=22.18`，`watch-pr` 与计划检查脚本使用 [Bun](https://bun.sh/)；实时 TLA+ 检查需 Java 11+ 与 TLC 1.7.4，Lean 证明提取需 Lean v4.34.1，均为按需自选）：

```bash
# 安装脚本子包锁定依赖（仅限开发检出目录）
(cd skills/poteto-mode/scripts && bun install --frozen-lockfile)
(cd skills/statechart/scripts && bun install --frozen-lockfile)

# 离线快速校验（单元测试 + Bun 测试 + Statechart + Typecheck + 兼容性报告检查）
npm run verify:offline

# 完整发布门槛（含独立 Codex 临时配置目录安装冒烟测试）
npm test

# 单跑插件元数据校验或路由/通道测试（零外部账户依赖）
node scripts/validate-plugin.mjs
node --test tests/routes.test.mjs tests/crew.test.mjs tests/kimi.test.mjs
```

**更新与卸载插件**：

```bash
# 更新快照并重装
codex plugin marketplace upgrade lyrastack-local
codex plugin remove lyrastack@lyrastack-local
codex plugin add lyrastack@lyrastack-local

# 彻底移除插件与市场注册（不会自动删除 ~/.lyrastack 或 Benny 可变状态）
codex plugin remove lyrastack@lyrastack-local
codex plugin marketplace remove lyrastack-local
```

</details>

<details>
<summary><strong>4. Windows Hook 故障排查退出码</strong></summary>

更新插件后请在桌面端重新确认 Hook 信任。Windows 钩子由 PowerShell 直接启动 `node.exe`，异常退出码含义如下（详见 [`docs/guide/02-poteto-mode.md`](./docs/guide/02-poteto-mode.md#check-windows-hook-failures)）：

| 退出码 | 排查项 |
| --- | --- |
| `10` | 宿主未传入 `PLUGIN_ROOT` |
| `11` | PowerShell 无法启动 `node.exe`，检查桌面端进程的 `PATH` |
| `12` | 宿主未传入 `PLUGIN_DATA` |
| `13` | Hook 输入不可读或缺少合法 `session_id` / 工作目录 |
| `14` | 事件处理失败，检查插件数据目录权限与内置资源 |

</details>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./assets/divider-dark.svg">
  <source media="(prefers-color-scheme: light)" srcset="./assets/divider-light.svg">
  <img alt="" src="./assets/divider-dark.svg" width="100%">
</picture>

## 鸣谢

### 上游项目与工程生态

- **[pstack](https://github.com/cursor/plugins/tree/main/pstack)**（作者：**Lauren Tan / `poteto`**）：本项目衍生自 `pstack 0.15.51`（锁定提交 [`a19705b9`](https://github.com/cursor/plugins/tree/a19705b938adff9da71d626b13e8c7901370f8ef/pstack)，MIT License）。上游原版红薯娘图标 [`assets/logo.png`](./assets/logo.png) 与源码溯源记录完整保留于 [`NOTICE`](./NOTICE)、[`UPSTREAM.md`](./UPSTREAM.md) 与 [`compatibility/report.md`](./compatibility/report.md)。
- **架构设计参考实现**（详见 [`docs/lyrastack.md`](./docs/lyrastack.md#设计取舍与复核)）：`agystack`、[mbokinala/pstack](https://github.com/mbokinala/pstack)、[semantic-craft/pstack-for-codex-latest](https://github.com/semantic-craft/pstack-for-codex-latest)、[ericlitman/open-pstack](https://github.com/ericlitman/open-pstack)、[backnotprop/pstack](https://github.com/backnotprop/pstack)。
- **连通的 Harness 与运行时生态**：OpenAI Codex CLI、[DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness)、[dsh-crew-x](https://github.com/xiaobaijiadepugongyingpai-coder/dsh-crew-x)、[Kimi Code CLI](https://github.com/MoonshotAI/kimi-code)、Antigravity CLI。

### 角色设定与二次元社区鸣谢

本项目 README 横幅与模型娘图鉴向中文开发者与二次元社区的「AI 娘」同人创作致敬，严格遵守非商业开源社区署名规范：

- **[上善无形](https://space.bilibili.com/4456176)**（Bilibili）：原创 OC「溟月」/ 鲸鱼娘（蓝色渐变长发、鲸类头鳍与鲸尾）原案作者，原设定以 **CC BY-NC-SA 4.0** 协议开放非商业二创。
- **[ZipZipPipe](https://space.bilibili.com/4168597)**（Bilibili）：《大AI和小AI们》AI 娘系列设定作者，在「上善无形」原案基础上完成女仆装 DeepSeek 鲸鱼娘二设，并塑造了广为流传的 ChatGPT 白龙娘、Kimi 娘、Gemini 娘等拟人化视觉形象。
- **[EDMOK/blue-fish-archive（蓝色大肥鱼档案馆）](https://github.com/EDMOK/blue-fish-archive)**：社区开源的鲸鱼娘表情包、角色参考与 DSH 经验档案库（**CC BY-NC-SA 4.0**，原图版权归各位原作者所有，非商业使用、同协议共享）。

> 本仓库非 OpenAI、Cursor、DeepSeek、Moonshot AI 或 Google 官方项目；相关产品名称与商标归各自所有者所有。社区二创角色视觉仅用于非商业开源项目展示。

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./assets/divider-dark.svg">
  <source media="(prefers-color-scheme: light)" srcset="./assets/divider-light.svg">
  <img alt="" src="./assets/divider-dark.svg" width="100%">
</picture>

## 许可证

本仓库采用**双层许可结构**，既完整保留上游 `pstack` 原作者的 MIT 授权，又为 LyraStack 原创部分启用 **MITNC-1.0（MIT + NO CLAUDE License）**：

| 覆盖范围 | 许可证 | 依据文件 |
| --- | --- | --- |
| **LyraStack 原创扩展与资产**（多模型路由脚本 `scripts/routes.mjs`、`check-panel.mjs`、`crew*.mjs`、`kimi.mjs`、`panel-cli.mjs`、`host-query.mjs`、中文文档、README 与原创 SVG） | **MIT + NO CLAUDE License (`MITNC-1.0`)** | [`LICENSE-LYRASTACK`](./LICENSE-LYRASTACK)（基于 [the-shop/mitnc](https://github.com/the-shop/mitnc)） |
| **上游 `pstack 0.15.51` 衍生基座**（Copyright © 2026 Lauren Tan） | **MIT License** | [`LICENSE`](./LICENSE)（经 `tests/compatibility-map.test.mjs` SHA-256 锁定）与 [`NOTICE`](./NOTICE) |
| **二次元社区同人设定元素** | **CC BY-NC-SA 4.0** | 遵循对应画师与开源档案库的非商业署名、相同方式共享约定 |

**关于 MITNC-1.0（白话速览，法律效力以 [`LICENSE-LYRASTACK`](./LICENSE-LYRASTACK) 原文为准）**：
- 对绝大多数开发者与企业完全按 MIT 宽松放行：自由使用、修改、分发、商用皆可。
- 明确将 **Anthropic, PBC 及其关联方、爬虫、训练/评估管线与 Claude / Claude Code 等产品** 排除在授权之外（`LicenseRef-MITNC-1.0` 属于 source-available 协议；独立第三方用户使用自选工具处理自有非 Anthropic 事务不受限制）。
- 翻译成大肥鱼能听懂的话：**白饭管够，但 Claude 禁止蹭饭。**

<br/>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./assets/footer-dark.svg">
  <source media="(prefers-color-scheme: light)" srcset="./assets/footer-light.svg">
  <img alt="LyraStack — Write less, verify deeper." src="./assets/footer-dark.svg" width="100%">
</picture>
