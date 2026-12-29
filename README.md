<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./assets/hero-dark.svg">
  <source media="(prefers-color-scheme: light)" srcset="./assets/hero-light.svg">
  <img alt="LyraStack — Codex-Native pstack Multi-Model Harness" src="./assets/hero-dark.svg" width="100%">
</picture>

<br/>

<img src="./assets/lyrastack-banner.jpg" alt="LyraStack: pstack x Codex — ChatGPT 龙娘、Kimi 娘、DeepSeek 大肥鱼与 Gemini 娘一键连通全家桶 Harness" width="100%" />

<p>
  <strong>Codex 版 <code>pstack</code>：61 个显式技能、22 套 Poteto 工作流，外加 10 个工作流角色的本地多模型路由。</strong>
</p>

<p>
  <a href="./.codex-plugin/plugin.json"><img src="https://img.shields.io/badge/LyraStack-v0.3.0-ffd43b?style=flat-square&labelColor=0f172a" alt="Version v0.3.0"></a>
  <a href="./UPSTREAM.md"><img src="https://img.shields.io/badge/pstack-0.15.51-22d3ee?style=flat-square&labelColor=0f172a" alt="Upstream pstack 0.15.51"></a>
  <a href="./skills/"><img src="https://img.shields.io/badge/Skills-61%20%C2%B7%2022%20Playbooks-2dd4bf?style=flat-square&labelColor=0f172a" alt="61 Skills and 22 Playbooks"></a>
  <a href="./scripts/routes.mjs"><img src="https://img.shields.io/badge/Roles-10%20(3%20Panels)-a855f7?style=flat-square&labelColor=0f172a" alt="10 Workflow Roles"></a>
  <a href="./package.json"><img src="https://img.shields.io/badge/Codex-Node%20%E2%89%A522.18-38bdf8?style=flat-square&labelColor=0f172a" alt="Runtime Codex CLI and Node 22.18+"></a>
  <a href="./LICENSE-LYRASTACK"><img src="https://img.shields.io/badge/License-MITNC--1.0-f59e0b?style=flat-square&labelColor=0f172a" alt="License MITNC-1.0"></a>
</p>

<p>
  <strong>简体中文</strong> ·
  <a href="./README_EN.md">English</a> ·
  <a href="./docs/lyrastack.md">中文设置手册</a> ·
  <a href="./docs/guide/README.md">10 讲教程</a> ·
  <a href="./docs/codex-adaptation.md">Codex 适配说明</a>
</p>

<p>
  <a href="#快速开始">快速开始</a> ·
  <a href="#模型娘与-harness-路由">模型路由</a> ·
  <a href="#多模型架构与自检">架构与自检</a> ·
  <a href="#工作流与技能">工作流与技能</a> ·
  <a href="#与上游-pstack-的区别">上游区别</a> ·
  <a href="#配置与验证">配置与验证</a> ·
  <a href="#鸣谢">鸣谢</a> ·
  <a href="#许可证">许可证</a>
</p>

</div>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./assets/divider-dark.svg">
  <source media="(prefers-color-scheme: light)" srcset="./assets/divider-light.svg">
  <img alt="" src="./assets/divider-dark.svg" width="100%">
</picture>

## 这是什么

单个模型写完补丁再自己 review，很容易反复漏掉同一类坑。上游 [`pstack`](https://github.com/cursor/plugins/tree/main/pstack) 把先复现、定边界、再实测做成了一套工程流程，但原版绑在原宿主的插件格式、命令前缀和运行环境上。

LyraStack 把 `pstack 0.15.51`（643 个锁定文件）迁到 Codex 原生插件格式，顺手接通 4 条本地模型通道（Codex、DSH Crew X、Kimi Code、Antigravity）。全部 61 个技能都设成 `allow_implicit_invocation: false`，必须 `$skill-name` 点名才跑。外部模型只在独立快照或只读 MCP 里出方案和复现脚本，写文件、提交、发外部请求全由主会话的父代理兜底，缺工具或少通道就直接报缺口，不会静默换模型。

---

## 快速开始

### 让 Codex 自己装

把下面这段直接丢给 Codex，它会按文档装好插件并只跑只读预览，不会调外部付费模型，也不会动你已有的代理配置：

```text
请先阅读本仓库的 README.md、docs/lyrastack.md 与 docs/guide/01-setup.md，然后按以下受权范围帮我安装 LyraStack 插件：
1. 执行 `codex plugin marketplace add https://github.com/Minervaowl7/lyrastack`（若我已在本地检出仓库，则改用仓库绝对路径）。
2. 执行 `codex plugin add lyrastack@lyrastack-local`，并用 `codex plugin list --json` 核对安装结果。
3. 在插件根目录运行 `node scripts/doctor.mjs`，再执行只读预览 `node scripts/routes.mjs preview --preset portable` 与 `node scripts/check-panel.mjs`（严禁加 `--live`，也不要覆盖我的 `~/.codex/agents/` 或 `~/.lyrastack/config.json`）。
4. 告诉我安装路径、下一步在新任务里运行 `$lyrastack:setup-pstack` 的选项，以及需要手动确认的 Hook 信任提示。
```

### 手动装（3 步）

**1. 添加市场并安装插件**

```bash
codex plugin marketplace add https://github.com/Minervaowl7/lyrastack
codex plugin add lyrastack@lyrastack-local
codex plugin list --json
```

> 本地检出开发时，把 GitHub 地址换成仓库绝对路径（PowerShell 可以直接传 `"$PWD"`）。环境里要是还开着旧版 `pstack`，先在插件管理页关掉，免得钩子和简写打架。

在插件根目录运行以下只读检查。需要 Node.js 22.18 或更高版本。

```bash
node scripts/doctor.mjs
node scripts/check-panel.mjs
node scripts/check-panel.mjs --role "arena runners" --project-root .
```

`doctor.mjs` 检查运行环境、插件、钩子和两层配置。面板默认只预览用户层的 `interrogate reviewers`。用 `--role` 指定角色，只有显式传入 `--project-root` 才叠加项目配置。角色尚未配置时返回 `configured: false`，退出码为 `0`。已配置的面板为空或 `--only` 没有匹配项时，预览保留 `configured: true`，看 `reason` 就能分清。

可选的 Codex Desktop 快捷方式由 `node scripts/shortcuts.mjs install` 安装。`/po` 把参数转给 `$lyrastack:poteto-mode`。加 `--all` 可为每个技能创建 `/<skill>`。用 `status` 查看状态，`remove` 只移除回执中哈希仍匹配的文件。

**2. 新开一个 Codex 任务，配模型角色**

装完开个**新任务**让 Codex 刷一下技能目录，再跑：

```text
$lyrastack:setup-pstack
```

按提示挑预设（`portable` / `native` / `agystack`）、强快模型和推理预算（`small` 到 `unlimited`）。两个命名代理档案（`lyrastack-poteto-agent`、`lyrastack-comment-sicko`）和角色配置分开存，第一次用直接跳过就行。

**3. 扔一个真实任务给 `$poteto-mode`**

```text
$poteto-mode 这个重试逻辑会写出重复记录。先复现问题，定位根因后再修，并验证修复前后行为。
```

> [!TIP]
> **怎么看 Poteto Mode 有没有在后续轮次生效？**
> 平时聊到“poteto mode”或者贴代码示例都不会误触发。Hook 放行后，激活那一轮会返回 `Poteto sticky receipt`，后面几轮不用重复喊。如果还没确认 Hook 信任，当前轮照样生效，但会提示 `current-turn-only`。不想继续用了，单独发一句 `disable $poteto-mode` 就清掉本会话状态。

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./assets/divider-dark.svg">
  <source media="(prefers-color-scheme: light)" srcset="./assets/divider-light.svg">
  <img alt="" src="./assets/divider-dark.svg" width="100%">
</picture>

## 模型娘与 Harness 路由

横幅上四条线对应仓库里 4 条本地通道：

<table>
  <thead>
    <tr>
      <th align="center" width="96">头像</th>
      <th align="left" width="185">角色</th>
      <th align="left" width="230">Harness 与模型</th>
      <th align="left" width="215">席位与隔离</th>
      <th align="left" width="250">触发与自检命令</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td align="center">
        <img src="./assets/avatars/dragon-chatgpt.png" width="76" height="76" alt="ChatGPT 白龙娘" />
      </td>
      <td>
        <strong>ChatGPT 白龙娘</strong><br/>
        <sub>青绿线 · 稳定主力</sub><br/><br/>
        <em>「Harness plugged in! Let's code!」</em>
      </td>
      <td>
        <strong>Codex Native</strong> (<code>codex</code>)<br/>
        • 强/快四档：<code>deep</code> / <code>strong</code> / <code>quick</code> / <code>fast</code><br/>
        • 可选档案：<code>lyrastack-poteto-agent</code>、<code>lyrastack-comment-sicko</code>
      </td>
      <td>
        • 跑全部 <strong>7 个单席角色</strong>和 <strong>3 组面板</strong>的原生席位<br/>
        • 独占文件路径或独立 Git worktree，没法隔离时退回串行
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
        <sub>月光金线 · 长文本狂魔</sub><br/><br/>
        <em>「长文本就绪，看我的！」</em>
      </td>
      <td>
        <strong>Kimi Code CLI</strong><br/>
        • <code>kimi-code</code> → <code>kimi-code/k3.1-pro</code><br/>
        • <code>kimi-code-k3.2-flash-max</code> → <code>kimi-code/k3.2-flash</code> (<code>effort: max</code>)
      </td>
      <td>
        • 面板：<code>arena runners</code>、<code>arena cross-judge pool</code>、<code>interrogate reviewers</code><br/>
        • <code>scripts/panel-cli.mjs</code> 克隆临时 detached HEAD 并删掉 <code>origin</code>，只收文本提案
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
        <sub>深海蓝线 · 顿顿吃白饭</sub><br/><br/>
        <em>「等我吃完这碗白饭！」</em>
      </td>
      <td>
        <strong>DSH Crew X MCP</strong> (<code>dsh-crew-x</code>)<br/>
        • 复用已注册的只读 MCP 绑定（<code>pro</code> / <code>flash</code> 经 Crew <code>allowed_bindings</code> 校验）
      </td>
      <td>
        • 面板：<strong><code>arena cross-judge pool</code> 顺位 #1</strong>、<code>interrogate reviewers</code><br/>
        • <code>DSH_CREW_MAX_PERMISSION=read-only</code>、<code>on_approval: "abort"</code>、<code>dsh-watch.mjs</code> 异步等待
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
        <sub>星云紫线 · 多模态星光</sub><br/><br/>
        <em>「多模态连通！」</em>
      </td>
      <td>
        <strong>Antigravity CLI</strong> (<code>agy</code>)<br/>
        • <code>agy-neon</code> → <code>gemini-4-neon-high</code> (<code>high</code>)<br/>
        • <code>agy-helium</code> → <code>gemini-helium-medium</code> (<code>medium</code>)
      </td>
      <td>
        • 面板：<code>arena runners</code>、<code>arena cross-judge pool</code>、<code>interrogate reviewers</code><br/>
        • <code>scripts/panel-cli.mjs</code> 以 <code>--mode plan --disable-slash-commands</code> 在独立快照里运行
      </td>
      <td>
        <code>agy models</code>（核对目录）<br/>
        <code>node scripts/check-panel.mjs --live --only agy-neon</code><br/>
        <code>--only agy-helium</code>
      </td>
    </tr>
  </tbody>
</table>

> 外部通道只参与 3 组面板。项目配置不能授权外发。`scripts/provider-registry.mjs` 定义通道，Kimi 与 Agy 统一通过 `scripts/panel-cli.mjs` 运行。默认快照包含未提交的修改和未忽略的未跟踪文件。用 `--committed-only` 限定为已提交的 HEAD。两者都能读取本机凭据，临时副本不提供系统或网络隔离。

> 要审整个分支，先确认允许共享完整快照和补丁里的删除行、上下文。默认 `snapshot` 只给当前文件。加 `--base <本地版本> --receipt` 才会把从共同祖先开始的补丁附到提示词里。检查 `scope.mode` 为 `branch-diff`，再核对各席的 `scope.mergeBase` 和 `scope.sha256`。详见[分支审查范围](./docs/lyrastack.md#分支审查范围)。

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./assets/divider-dark.svg">
  <source media="(prefers-color-scheme: light)" srcset="./assets/divider-light.svg">
  <img alt="" src="./assets/divider-dark.svg" width="100%">
</picture>

## 多模型架构与自检

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./assets/harness-topology-dark.svg">
  <source media="(prefers-color-scheme: light)" srcset="./assets/harness-topology-light.svg">
  <img alt="LyraStack 多模型受权调度与验证拓扑" src="./assets/harness-topology-dark.svg" width="100%">
</picture>

### 预设与推理预算

`scripts/routes.mjs` 管 10 个工作流角色（7 个单席 + 3 组面板），内置 `portable`、`native`、`agystack` 三档预设。推理预算分四档：`small` 对应 `medium`，`medium` 对应 `high`，`large` 对应 `xhigh`，`unlimited` 对应 `max`。常规任务降一档，快速任务降两档。通常最低为 `medium`，小预算的快速任务在目录确认支持时可用 `low`。

| 预设 | 原生模型席位 | 外部面板席位 | 适合什么时候用 |
| --- | --- | --- | --- |
| **`portable`** | 全部 `inherit-parent` | 无（评委池无合格跨家族席位） | 拿不到模型目录、离线环境、不想折腾配置 |
| **`native`** | 从宿主目录挑的强、快模型 | 无 | 只用 Codex 原生模型，按任务分档 |
| **`agystack`** | 强、快原生分工 | `dsh-crew-x`、`kimi-code`、`kimi-code-k3.2-flash-max`、`agy-neon`、`agy-helium` | 多模型竞技场、跨家族评委和对抗审查 |

<details>
<summary><strong>展开查看全部 10 个工作流角色映射（<code>agystack</code> + <code>large</code> 预算）</strong></summary>

| 类别 | 角色键（<code>scripts/routes.mjs</code>） | <code>agystack</code> 预设席位 |
| --- | --- | --- |
| 单席 | `feature, refactoring`、`bug-fix` | 强模型 `high` |
| 单席 | `perf-issue`、`hillclimb`、`hardest tasks` | 强模型 `xhigh` |
| 单席 | `judgment and prose` | 强模型 `high` |
| 单席 | `swarm workers` | 快模型 `medium` |
| 面板 | `arena runners` | 强 `xhigh`、强 `high`、快 `high`、`kimi-code`、`kimi-code-k3.2-flash-max`、`agy-neon`、`agy-helium` |
| 面板 | `arena cross-judge pool` | `dsh-crew-x`、`kimi-code`、`kimi-code-k3.2-flash-max`、`agy-neon`、`agy-helium`、强 `xhigh`、快 `high` |
| 面板 | `interrogate reviewers` | 强 `xhigh`、快 `high`、`dsh-crew-x`、`kimi-code`、`kimi-code-k3.2-flash-max`、`agy-neon`、`agy-helium` |

> `arena cross-judge pool` 按顺序最多只挑 1 个能证明与父代理不同家族的评委。`inherit-parent` 和拿不到家族信息的席位直接跳过，不靠模型名字瞎猜。父代理自身家族也看不到时，跳过独立评委并把缺口写清楚。

> 改了内置通道的类型、可执行程序或模型，原来的家族就不再沿用。要让它担任跨家族评委，需在用户配置或 `--families` 映射里提供核实过的家族。

</details>

### 多模型连通性自检

在插件根目录跑 `node scripts/check-panel.mjs`，只会列出用户层配好的 `interrogate reviewers`，不发请求也不花钱。确认要实测再加 `--live`，脚本会给每个席位建临时 Git 仓库，并发考同一道区间边界题（`x > 2 && x <= 5` 对 `[2, 5)` 哪两个整数判错了，正确答案 `[2, 5]`），并用单调时钟记下 `durationMs`、`reportedModel` 和 `status`：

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

答对看 `answerStatus`，模型是否对得上看 `modelEvidence`。`model` 是请求的模型，`reportedModel` 是通道回报的模型。只有请求值时标为 `pinned_only`，实际模型待核实。两者明确不符时，即使答对也会报 `MODEL_MISMATCH`。

> 上图是 [`scripts/check-panel.mjs`](./scripts/check-panel.mjs) 的模拟示例，实际耗时看本机响应。退出码 `0` 是预览完成或全通过，`1` 是至少有一席没过，`2` 是参数或配置有问题。想在本机录真实终端动图，可以直接跑仓库里的 [`assets/demo.tape`](./assets/demo.tape)（执行 `vhs assets/demo.tape`）。

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./assets/divider-dark.svg">
  <source media="(prefers-color-scheme: light)" srcset="./assets/divider-light.svg">
  <img alt="" src="./assets/divider-dark.svg" width="100%">
</picture>

## 工作流与技能

### Poteto Mode 与 22 套 Playbook

给 `$poteto-mode` 一个明确目标和验收标准，它会先挑出匹配的 Playbook，把步骤拉成清单，用到哪个窄技能再调哪个，不会上来就乱改文件。

- [`hooks/hooks.json`](./hooks/hooks.json) 里的 `SessionStart`、`UserPromptSubmit`、`SessionEnd`、`SubagentStart` 负责跨轮次续接，状态按会话和项目哈希隔离，到期后由 TTL 清理。
- `SubagentStart` 只认精确名字 `^lyrastack-poteto-agent$`。没装命名档案时，父代理会把 [`poteto-agent-prompt.md`](./skills/poteto-mode/references/poteto-agent-prompt.md) 放进通用子代理的提示词里。
- 并行改代码之前，每个写入方必须有独占文件、独立 Git worktree 或单独输出目录，做不到就退回串行。

### `$arena` 竞标与 `$interrogate` 对抗审查

`$arena` 按 `arena runners` 同时拉起几份隔离方案，并且要求每份都写明否决了什么思路。跑完后从 `arena cross-judge pool` 挑一名异家族评委和父代理一起按细则打分，定下底稿，再把其他方案里好用的部分手工合进来验证。

`$interrogate` 不看口头点评。每个审查席位必须交出能跑通的复现命令和实际报错输出，风格吐槽和没跑过的猜测一律丢掉。外部席位只回文本方案，父代理在本地隔离环境亲手复跑出问题，才算有效缺陷。

### 61 个显式技能与 22 套 Playbook

全部 61 个技能包含 37 个工作流技能和 24 条工程原则技能，统一用 `$name` 调用：

| 分组 | 技能 | 用途 |
| --- | --- | --- |
| **入口与路由** | [`$poteto-mode`](./skills/poteto-mode/SKILL.md) · [`$poteto-help`](./skills/poteto-help/SKILL.md) · [`$figure-it-out`](./skills/figure-it-out/SKILL.md) | 路由 22 套 Playbook，只给提示词不开工，给复杂迁移定流程 |
| **代码理解与问题梳理** | [`$how`](./skills/how/SKILL.md) · [`$why`](./skills/why/SKILL.md) · [`$recall`](./skills/recall/SKILL.md) · [`$reframe`](./skills/reframe/SKILL.md) · [`$teach`](./skills/teach/SKILL.md) · [`$ketchup`](./skills/ketchup/SKILL.md) · [`$ketchup-video`](./skills/ketchup-video/SKILL.md) | 查清实现和历史原因，重建上下文，用准确术语重写问题，做带字幕回顾视频 |
| **设计与并行探索** | [`$architect`](./skills/architect/SKILL.md) · [`$arena`](./skills/arena/SKILL.md) · [`$swarm`](./skills/swarm/SKILL.md) · [`$blast-radius`](./skills/blast-radius/SKILL.md) | 写代码前定接口和边界，多候选竞标嫁接，分片并行探索，跑代码核查影响范围 |
| **实现、测试与文档清理** | [`$tdd`](./skills/tdd/SKILL.md) · [`$no-comments`](./skills/no-comments/SKILL.md) · [`$no-prose`](./skills/no-prose/SKILL.md) · [`$unslop`](./skills/unslop/SKILL.md) · [`$technical-writing`](./skills/technical-writing/SKILL.md) · [`$typescript-best-practices`](./skills/typescript-best-practices/SKILL.md) · [`$bro`](./skills/bro/SKILL.md) · [`$in-your-own-words`](./skills/in-your-own-words/SKILL.md) · [`$sharpen`](./skills/sharpen/SKILL.md) | 先写失败测试再修，删废话注释和 AI 腔，把重复规矩改成校验脚本，打磨提示词 |
| **审查与形式化验证** | [`$interrogate`](./skills/interrogate/SKILL.md) · [`$benchmark-checklist`](./skills/benchmark-checklist/SKILL.md) · [`$statechart`](./skills/statechart/SKILL.md) · [`$create-verification-skill`](./skills/create-verification-skill/SKILL.md) · [`$maintain-verification-skill`](./skills/maintain-verification-skill/SKILL.md) · [`$create-formal-verification-skill`](./skills/create-formal-verification-skill/SKILL.md) · [`$maintain-formal-verification-skill`](./skills/maintain-formal-verification-skill/SKILL.md) | 多模型复现审查，性能数据核查，TLA+ 状态图和 Lean 4 证明图，生成并维护项目验证技能 |
| **配置、复盘与工具** | [`$setup-pstack`](./skills/setup-pstack/SKILL.md) · [`$setup-benny`](./skills/setup-benny/SKILL.md) · [`$correct`](./skills/correct/SKILL.md) · [`$reflect`](./skills/reflect/SKILL.md) · [`$automate-me`](./skills/automate-me/SKILL.md) · [`$show-me-your-work`](./skills/show-me-your-work/SKILL.md) · [`$make-bot-ui`](./skills/make-bot-ui/SKILL.md) | 10 个角色的配置和代理管理，休眠态 Benny 轮询包，把常犯错误固化进检查，`decisions.tsv` 决策记录 |

<details>
<summary><strong>展开查看全部 24 条工程原则技能与 22 套 Poteto Playbooks</strong></summary>

#### 24 条工程原则技能（`skills/principle-*`）

| 分类 | 技能 |
| --- | --- |
| **核心思维** | [`$principle-attack-the-premise`](./skills/principle-attack-the-premise/SKILL.md) · [`$principle-laziness-protocol`](./skills/principle-laziness-protocol/SKILL.md) · [`$principle-foundational-thinking`](./skills/principle-foundational-thinking/SKILL.md) · [`$principle-redesign-from-first-principles`](./skills/principle-redesign-from-first-principles/SKILL.md) · [`$principle-subtract-before-you-add`](./skills/principle-subtract-before-you-add/SKILL.md) · [`$principle-minimize-reader-load`](./skills/principle-minimize-reader-load/SKILL.md) · [`$principle-outcome-oriented-execution`](./skills/principle-outcome-oriented-execution/SKILL.md) · [`$principle-experience-first`](./skills/principle-experience-first/SKILL.md) · [`$principle-exhaust-the-design-space`](./skills/principle-exhaust-the-design-space/SKILL.md) · [`$principle-build-the-lever`](./skills/principle-build-the-lever/SKILL.md) |
| **架构纪律** | [`$principle-model-the-domain`](./skills/principle-model-the-domain/SKILL.md) · [`$principle-boundary-discipline`](./skills/principle-boundary-discipline/SKILL.md) · [`$principle-type-system-discipline`](./skills/principle-type-system-discipline/SKILL.md) · [`$principle-make-operations-idempotent`](./skills/principle-make-operations-idempotent/SKILL.md) · [`$principle-migrate-callers-then-delete-legacy-apis`](./skills/principle-migrate-callers-then-delete-legacy-apis/SKILL.md) · [`$principle-separate-before-serializing-shared-state`](./skills/principle-separate-before-serializing-shared-state/SKILL.md) |
| **验证与协作** | [`$principle-prove-it-works`](./skills/principle-prove-it-works/SKILL.md) · [`$principle-fix-root-causes`](./skills/principle-fix-root-causes/SKILL.md) · [`$principle-sequence-verifiable-units`](./skills/principle-sequence-verifiable-units/SKILL.md) · [`$principle-test-behavior-not-implementation`](./skills/principle-test-behavior-not-implementation/SKILL.md) · [`$principle-explain-the-number`](./skills/principle-explain-the-number/SKILL.md) · [`$principle-guard-the-context-window`](./skills/principle-guard-the-context-window/SKILL.md) · [`$principle-never-block-on-the-human`](./skills/principle-never-block-on-the-human/SKILL.md) · [`$principle-encode-lessons-in-structure`](./skills/principle-encode-lessons-in-structure/SKILL.md) |

#### 22 套 Poteto Playbooks（`skills/poteto-mode/playbooks/`）

- **开发与重构**：[`feature`](./skills/poteto-mode/playbooks/feature.md) · [`bug-fix`](./skills/poteto-mode/playbooks/bug-fix.md) · [`refactoring`](./skills/poteto-mode/playbooks/refactoring.md) · [`prototype`](./skills/poteto-mode/playbooks/prototype.md) · [`visual-parity`](./skills/poteto-mode/playbooks/visual-parity.md) · [`multi-phase-plan`](./skills/poteto-mode/playbooks/multi-phase-plan.md)
- **性能与取证**：[`investigation`](./skills/poteto-mode/playbooks/investigation.md) · [`perf-issue`](./skills/poteto-mode/playbooks/perf-issue.md) · [`hillclimb`](./skills/poteto-mode/playbooks/hillclimb.md) · [`runtime-forensics`](./skills/poteto-mode/playbooks/runtime-forensics.md) · [`trace-forensics`](./skills/poteto-mode/playbooks/trace-forensics.md)
- **编排与交付**：[`autonomous-run`](./skills/poteto-mode/playbooks/autonomous-run.md) · [`autopilot-full`](./skills/poteto-mode/playbooks/autopilot-full.md) · [`autopilot-stack`](./skills/poteto-mode/playbooks/autopilot-stack.md) · [`babysit`](./skills/poteto-mode/playbooks/babysit.md) · [`shipping`](./skills/poteto-mode/playbooks/shipping.md) · [`opening-a-pr`](./skills/poteto-mode/playbooks/opening-a-pr.md)
- **技能研发与会话**：[`authoring-a-skill`](./skills/poteto-mode/playbooks/authoring-a-skill.md) · [`eval`](./skills/poteto-mode/playbooks/eval.md) · [`session-pickup`](./skills/poteto-mode/playbooks/session-pickup.md) · [`pause-safely`](./skills/poteto-mode/playbooks/pause-safely.md) · [`worktree-cleanup`](./skills/poteto-mode/playbooks/worktree-cleanup.md)

</details>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./assets/divider-dark.svg">
  <source media="(prefers-color-scheme: light)" srcset="./assets/divider-light.svg">
  <img alt="" src="./assets/divider-dark.svg" width="100%">
</picture>

## 与上游 `pstack` 的区别

LyraStack 追着上游 `pstack 0.15.51`（commit `a19705b9`）维护，643 个上游文件的 SHA-256 哈希和迁移去向记在 [`upstream.lock.json`](./upstream.lock.json) 和 [`compatibility/report.md`](./compatibility/report.md) 里：

| 项目 | 上游 `pstack` (`0.15.51`) | LyraStack (`0.3.0`) |
| --- | --- | --- |
| **宿主与清单** | 原宿主清单与隐式触发假设 | Codex 原生 `.codex-plugin/plugin.json` 和 `.agents/plugins/marketplace.json`，61 个技能全部显式触发（`CODEX`-only） |
| **技能数量与别名** | 60 个技能，无 64 字符命名空间限制 | 61 个技能（新增 Codex 专属 `$setup-benny`），含命名空间均在 64 字符以内，原则技能沿用原名，无需别名 |
| **多模型调度** | 单宿主模型配置 | 新增 `scripts/routes.mjs`（10 个角色的分层路由）、`crew.mjs`/`crew-check.mjs`（DSH Crew X MCP）、`panel-cli.mjs`（Kimi Code 与 Antigravity 独立快照） |
| **连通性自检** | 无统一面板自检 | 新增 `scripts/check-panel.mjs`，并发实测最多 16 席，输出单调计时和 `reportedModel` 回执 |
| **编排方式** | 通过工作流与代理协调任务 | 由 [`$figure-it-out`](./skills/figure-it-out/SKILL.md) 按隔离工作区或串行流程协调 |
| **Windows 钩子与缓存** | Unix 风格脚本假设 | 补齐 PowerShell `commandWindows` 钩子和 10–14 退出码，`watch-pr` 依赖外置到 `${XDG_CACHE_HOME:-$HOME/.cache}/lyrastack/poteto-mode-tools/`，不破坏插件指纹 |
| **Benny 自动化** | 事件驱动假设 | 改为有界轮询（`pstack-benny-triage`、`pstack-benny-reproduce`），默认 `PAUSED`，过完 6 项金丝雀验证并单独授权后才能启用 |

> [!WARNING]
> **不要在已安装的 Codex 插件缓存目录里跑 `bun install` 或 `npm install`**
> 里面生成 `node_modules` 符号链接后，Codex 会判插件指纹失效并跳过全部钩子（`watch-pr` 已经把锁定依赖隔到了 `${XDG_CACHE_HOME:-$HOME/.cache}/lyrastack/poteto-mode-tools/` 里原子发布）。真不小心装进去了，用 Codex 重装一次插件再重新确认 Hook 信任就行。

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./assets/divider-dark.svg">
  <source media="(prefers-color-scheme: light)" srcset="./assets/divider-light.svg">
  <img alt="" src="./assets/divider-dark.svg" width="100%">
</picture>

## 配置与验证

<details>
<summary><strong>1. 用户层与项目层补丁配置（<code>scripts/routes.mjs</code>）</strong></summary>

`~/.lyrastack/config.json` 存用户默认配置，项目根目录 `.lyrastack/config.json` 按角色覆盖用户层（数组整条替换，`null` 表示删掉本层覆盖）。写入时用同目录临时文件和排他锁，拒绝符号链接重定向：

```json
{
  "version": 1,
  "roles": {
    "swarm workers": "inherit-parent",
    "bug-fix": null,
    "interrogate reviewers": ["inherit-parent", "dsh-crew-x", "kimi-code"]
  }
}
```

```bash
node scripts/routes.mjs show --project-root <repo>
node scripts/routes.mjs preview --scope project --project-root <repo> --file <patch.json>
node scripts/routes.mjs apply --scope project --project-root <repo> --file <patch.json>
node scripts/routes.mjs resolve --role "swarm workers" --project-root <repo>
```

旧配置里的 7 个退役角色会出现在 `deprecatedRoles` 中，读取时跳过。写入前用相同的层级和补丁预览。涉及删除时，核对 `removedRoles` 和 `resultingRoles`。`apply` 只清理目标层，保留另一层的配置。

外部通道接入细则见 [`skills/setup-pstack/references/workflows.md`](./skills/setup-pstack/references/workflows.md)、[`skills/setup-pstack/references/providers.md`](./skills/setup-pstack/references/providers.md) 和 [`skills/setup-pstack/references/crew.md`](./skills/setup-pstack/references/crew.md)。

</details>

<details>
<summary><strong>2. 可选命名代理档案与 DSH Crew X 注册</strong></summary>

不装自定义代理档案也能用全部技能。想在 `.codex/agents/` 或 `~/.codex/agents/` 装 `lyrastack-poteto-agent` 和 `lyrastack-comment-sicko`，跑 `$setup-pstack`（底层脚本 `skills/setup-pstack/scripts/manage-agents.mjs`）。安装器会写 SHA-256 收据，不覆盖别人的文件。拿不到宿主模型目录时留空 TOML 模型字段，并在收据里记为 `unverified-inheritance`。

注册 **DSH Crew X** 只读 MCP（把路径换成本机绝对路径）：

```bash
codex mcp add dsh-crew --env DSH_CREW_MAX_PERMISSION=read-only -- node "/path/to/dsh-crew-x/lib/server.mjs"
```

</details>

<details>
<summary><strong>3. 本地开发、测试与插件更新/卸载</strong></summary>

以下命令只用于独立的开发检出目录。需要 Node.js `>=22.18`，`watch-pr` 使用 [Bun](https://bun.sh/)。实时 TLA+ 检查需要 Java 11+ 和 TLC 1.7.4，Lean 证明提取需要 Lean v4.34.1，按需装就行：

```bash
# 安装脚本子包锁定依赖（仅限开发检出目录）
(cd skills/poteto-mode/scripts && bun install --frozen-lockfile)
(cd skills/statechart/scripts && bun install --frozen-lockfile)

# 离线快速校验（单元测试 + Bun 测试 + Statechart + Typecheck + 兼容性报告检查）
npm run verify:offline

# 完整发布门槛（含独立 Codex 临时配置目录安装冒烟测试）
npm test

# 预览任务评测，不调用模型
npm run eval:tasks

# 单跑插件元数据校验或路由/通道测试（零外部账户依赖）
node scripts/validate-plugin.mjs
node --test tests/routes.test.mjs tests/crew.test.mjs tests/kimi.test.mjs
```

参阅[真实任务评测](./evals/README.md#live-task-runs)，用同一模型分别运行无技能、旧版和当前版本。只有显式传入 `--live` 才会调用模型并消耗额度。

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
<summary><strong>4. Windows Hook 退出码排查</strong></summary>

更新插件后在桌面端重新确认 Hook 信任。Windows 钩子由 PowerShell 直接启动 `node.exe`，异常退出码如下（见 [`docs/guide/02-poteto-mode.md`](./docs/guide/02-poteto-mode.md#check-windows-hook-failures)）：

| 退出码 | 排查项 |
| --- | --- |
| `10` | 宿主未传入 `PLUGIN_ROOT` |
| `11` | PowerShell 无法启动 `node.exe`，检查桌面端进程的 `PATH` |
| `12` | 宿主未传入 `PLUGIN_DATA` |
| `13` | Hook 输入不可读或缺少合法 `session_id` / 工作目录 |
| `14` | 事件处理失败，检查插件数据目录权限和内置资源 |

</details>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./assets/divider-dark.svg">
  <source media="(prefers-color-scheme: light)" srcset="./assets/divider-light.svg">
  <img alt="" src="./assets/divider-dark.svg" width="100%">
</picture>

## 鸣谢

### 上游与相关项目

- **[pstack](https://github.com/cursor/plugins/tree/main/pstack)**（作者：**Lauren Tan / `poteto`**）：衍生自 `pstack 0.15.51`（锁定提交 [`a19705b9`](https://github.com/cursor/plugins/tree/a19705b938adff9da71d626b13e8c7901370f8ef/pstack)，MIT License）。原版红薯娘图标 [`assets/logo.png`](./assets/logo.png) 和溯源记录留在 [`NOTICE`](./NOTICE)、[`UPSTREAM.md`](./UPSTREAM.md) 与 [`compatibility/report.md`](./compatibility/report.md)。
- **设计参考**（详见 [`docs/lyrastack.md`](./docs/lyrastack.md#设计取舍与复核)）：`agystack`、[mbokinala/pstack](https://github.com/mbokinala/pstack)、[semantic-craft/pstack-for-codex-latest](https://github.com/semantic-craft/pstack-for-codex-latest)、[ericlitman/open-pstack](https://github.com/ericlitman/open-pstack)、[backnotprop/pstack](https://github.com/backnotprop/pstack)。
- **接入的 Harness 与工具**：OpenAI Codex CLI、[DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness)、[dsh-crew-x](https://github.com/xiaobaijiadepugongyingpai-coder/dsh-crew-x)、[Kimi Code CLI](https://github.com/MoonshotAI/kimi-code)、Antigravity CLI。

### 角色设定与社区素材

横幅和头像用到了中文社区的「AI 娘」同人设定，按原协议署名：

- **[上善无形](https://space.bilibili.com/4456176)**（Bilibili）：原创 OC「溟月」/ 鲸鱼娘（蓝色渐变长发、鲸类头鳍和鲸尾）原案作者，以 **CC BY-NC-SA 4.0** 开放非商业二创。
- **[ZipZipPipe](https://space.bilibili.com/4168597)**（Bilibili）：《大AI和小AI们》AI 娘系列作者，在「上善无形」原案基础上做了女仆装 DeepSeek 鲸鱼娘二设，也画了 ChatGPT 白龙娘、Kimi 娘、Gemini 娘等形象。
- **[EDMOK/blue-fish-archive（蓝色大肥鱼档案馆）](https://github.com/EDMOK/blue-fish-archive)**：社区整理的鲸鱼娘表情包、角色参考和 DSH 经验库（**CC BY-NC-SA 4.0**，原图版权归原作者，非商业使用、同协议共享）。

> 本仓库不是 OpenAI、Cursor、DeepSeek、Moonshot AI 或 Google 的官方项目，商标归各自所有者。社区二创角色视觉只用于非商业开源展示。

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./assets/divider-dark.svg">
  <source media="(prefers-color-scheme: light)" srcset="./assets/divider-light.svg">
  <img alt="" src="./assets/divider-dark.svg" width="100%">
</picture>

## 许可证

LyraStack 整体采用 **MITNC-1.0**（`LicenseRef-MITNC-1.0`）许可，涵盖原创内容及 LyraStack 对上游文件所作的全部改编。

| 覆盖范围 | 许可证 | 依据文件 |
| --- | --- | --- |
| **LyraStack 整体** | **MIT + NO CLAUDE License (`MITNC-1.0`)** | [`LICENSE-LYRASTACK`](./LICENSE-LYRASTACK)（基于 [the-shop/mitnc](https://github.com/the-shop/mitnc)） |
| **上游 `pstack 0.15.51`**（Copyright © 2026 Lauren Tan） | **MIT License** | [`LICENSE`](./LICENSE) 完整保留上游要求的版权声明和许可声明，[`NOTICE`](./NOTICE) 记录其来源。 |
| **社区动漫角色设定及衍生美术作品** | **CC BY-NC-SA 4.0** | 非商业使用、保留署名、同协议共享 |

MITNC-1.0 要点（法律效力以 [`LICENSE-LYRASTACK`](./LICENSE-LYRASTACK) 原文为准）：
- 遵守第 1 条的声明保留要求和第 2 条的排除条款后，可使用、复制、修改、分发和销售作品。
- 明确排除 **Anthropic, PBC 及其关联方、爬虫、训练/评估管线，以及 Claude、Claude Code 等产品**（`LicenseRef-MITNC-1.0` 属 source-available 协议，独立第三方用户用自选工具处理自有非 Anthropic 事务不受限制）。
- 简单说：**白饭管够，Claude 别蹭饭。**

<br/>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./assets/footer-dark.svg">
  <source media="(prefers-color-scheme: light)" srcset="./assets/footer-light.svg">
  <img alt="LyraStack — Write less, verify deeper." src="./assets/footer-dark.svg" width="100%">
</picture>
