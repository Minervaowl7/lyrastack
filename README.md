<h1 align="center">
  <picture>
    <source media="(max-width: 600px) and (prefers-color-scheme: dark)" srcset="./assets/lyra/night-shift-small.webp">
    <source media="(max-width: 600px)" srcset="./assets/lyra/day-shift-small.webp">
    <source media="(prefers-color-scheme: dark)" srcset="./assets/lyra/night-shift.webp">
    <img src="./assets/lyra/day-shift.webp" alt="LyraStack · pstack × Codex | 白龙娘坐在天文台的窗边，用笔记本写代码。" width="100%">
  </picture>
</h1>

<p align="center"><strong>LyraStack 是为 Codex 深度定制的 <a href="./UPSTREAM.md">pstack</a> 二改。</strong><br>白龙娘用 Poteto 修 bug，其他模型按需评审。</p>

<p align="center">
  <a href="./.codex-plugin/plugin.json"><img src="./assets/lyra/version.svg" height="24" alt="LyraStack v0.3.3"></a>
  <a href="./skills/"><img src="./assets/lyra/skills.svg" height="24" alt="61 Skills · 22 Playbooks"></a>
  <a href="./LICENSE-LYRASTACK"><img src="./assets/lyra/license.svg" height="24" alt="MITNC-1.0"></a>
</p>

<p align="center"><strong>中文</strong> · <a href="./README_EN.md">English</a>　<a href="#安装">安装</a> · <a href="#poteto-mode">Poteto</a> · <a href="#模型娘与-harness">模型娘</a> · <a href="https://minervaowl7.github.io/lyrastack/">在线速查</a></p>

## 安装

准备好支持 `codex plugin` 的 Codex CLI 和 Node.js 22.18+。已启用旧版 pstack 的话，先停用它。

<details>
<summary><strong>复制给 Codex，让它帮你安装</strong></summary>

```text
请从下方仓库安装 LyraStack。
https://github.com/Minervaowl7/lyrastack
先读 docs/guide/01-setup.md 和
docs/lyrastack.md，再按指南添加市场、
安装插件。用这条命令核对版本。
codex plugin list --json
在插件根目录执行两项只读检查。
node scripts/doctor.mjs
node scripts/routes.mjs preview --preset portable
保留角色、代理和 Hook 信任设置。
不要调用外部模型。
告诉我新任务里怎么试用。
```

</details>

**1.** 在终端安装，确认列表里有 `lyrastack@lyrastack-local`。

```sh
codex plugin marketplace add https://github.com/Minervaowl7/lyrastack
codex plugin add lyrastack@lyrastack-local
codex plugin list --json
```

**2.** 在项目里新开 Codex 任务。`portable` 沿用当前模型，先看差异再决定是否写入。

```text
$lyrastack:setup-pstack
预览 portable，保留已有配置。
```

**3.** 接着试一次只读调查。

```text
$poteto-mode 怎么跑测试？
只读查找命令和出处。
不跑测试，不调用外部模型。
```

本地安装请用[发行包](https://github.com/Minervaowl7/lyrastack/releases/latest)解压后的干净目录，在该目录把第一条命令换成 `codex plugin marketplace add "$PWD"`。不要直接注册含开发依赖的工作目录。

需要跨轮延续时，安装或升级后先在 `/hooks` 复核 LyraStack 的五项钩子。即使启动命令没变，插件内容变化也会使旧授权失效。[中文入门](./docs/guide/start-zh.md) · [检查安装副本的信任状态](./docs/lyrastack.md#升级后检查跨轮延续)。

## 为 Codex 改了什么

[pstack 0.15.51](./UPSTREAM.md) 已经有 Poteto、并行候选和交叉审查。LyraStack 把这套流程接到 Codex，重点改了三处。

- **调用方式**　用 [Codex 插件](./.codex-plugin/plugin.json) 注册技能，以 `$lyrastack:poteto-mode` 明确点名。可信 Hook 按会话和项目保存状态，Windows 也有[退出码说明](./docs/guide/02-poteto-mode.md#check-windows-hook-failures)。
- **模型分工**　[10 个工作流角色](./scripts/routes.mjs) 分成 7 个单席和 3 组面板。项目可以只改一个角色。命名代理可选，外部模型只参与面板。
- **审查范围**　[分支审查](./skills/setup-pstack/references/providers.md) 可用 `--base` 附上从合并基点算起的补丁。回执里有补丁的 SHA-256，方便核对不同评审者拿到的内容。`snapshot` 只覆盖当前文件。

[Codex 适配说明](./docs/codex-adaptation.md) · [中文设置手册](./docs/lyrastack.md) · [完整教程](./docs/guide/README.md)

## Poteto Mode

在请求开头写 `$poteto-mode`。说清发生了什么、允许改哪里、做到哪一步算通过。

```text
$poteto-mode 下单超时后重试，生成了两笔订单。
先复现，再补回归测试。修完重放同一请求，
确认只创建一笔订单，新请求仍可正常下单。
只在本地验证，不提交。
```

Poteto 会选[修复流程](./skills/poteto-mode/playbooks/bug-fix.md)，先证明问题存在，再按原路径复测。想先读代码，把要求换成“只读追踪重试路径”。

> [!TIP]
> 点名即在本轮生效。看见可信 Hook 返回 `Poteto sticky receipt`，同一项目的这次会话就能继续用。没有回执，下轮再点名。单独发送 `disable $poteto-mode` 可退出当前会话的模式。

### 按任务选技能

<table>
  <tr><th width="92">任务</th><th align="left">发给 Codex 的第一句话</th></tr>
  <tr><td align="center">追踪</td><td><a href="./skills/how/SKILL.md"><code>$how</code></a> 追踪一次重试，指出在哪一步检查订单号。</td></tr>
  <tr><td align="center">分工</td><td><a href="./skills/swarm/SKILL.md"><code>$swarm</code></a> 按模块分头查，汇总哪些入口会重试。</td></tr>
  <tr><td align="center">比选</td><td><a href="./skills/arena/SKILL.md"><code>$arena</code></a> 试两种修法，比较并发测试结果和迁移成本。</td></tr>
  <tr><td align="center">审查</td><td><a href="./skills/interrogate/SKILL.md"><code>$interrogate</code></a> 找出能让订单重复的请求。只报能复现的问题。</td></tr>
</table>

[61 个技能](./skills/) 都需要显式调用，其中包括 [24 个工程原则](./docs/guide/08-principles.md)。[22 套 Playbook](./skills/poteto-mode/playbooks/) 是 Poteto 按任务挑选的步骤。

拿不准用哪个？打开[在线速查](https://minervaowl7.github.io/lyrastack/)，从 12 个常用任务里选一项，填入自己的情况，复制提示词并查看验收方法。也可以直接问 [`$poteto-help`](./skills/poteto-help/SKILL.md)。

[技能索引](./docs/quick-reference/README.md) · [离线交互版](./docs/quick-reference/index.html)

## 模型娘与 Harness

白龙娘代表 Codex 原生代理。她能动手修 bug，也能审补丁。想看评审名单里谁明确指定了 Codex 模型和推理档位？在插件根目录运行这条命令。

```sh
node scripts/check-panel.mjs --only codex
```

这条命令只读配置。用 `portable` 预设时，评审席位继承父模型（`inherit-parent`）。这时 `--only codex` 会返回 `NO_MATCHING_PROVIDER`，表示没有显式指定的席位。它不检测 Codex 是否安装或在线。

<table>
  <tr>
    <td align="center" width="88" valign="middle"><img width="64" src="./assets/avatars/dragon-chatgpt.png" alt="ChatGPT · 白龙娘"></td>
    <td><strong>ChatGPT · 白龙娘</strong>　Codex<br>“先把复现步骤给我。” 追踪重试路径，修好后重放原请求。<br><code>codex</code></td>
  </tr>
  <tr>
    <td align="center" width="88" valign="middle"><img width="64" src="./assets/avatars/kimi-flute.png" alt="Kimi · 月夜笛手"></td>
    <td><strong>Kimi · 月夜笛手</strong>　Kimi Code<br>“卷宗放左边，笛子放右边。” 让她对照长规格找出漏掉的条件。<br><code>kimi-code</code> · <code>kimi-code-k3.2-flash-max</code></td>
  </tr>
  <tr>
    <td align="center" width="88" valign="middle"><img width="64" src="./assets/avatars/whale-deepseek.png" alt="DeepSeek · 大肥鱼"></td>
    <td><strong>DeepSeek · 大肥鱼</strong>　DSH Crew X<br>通过只读 MCP 提供复现建议。实际模型由 Crew 绑定决定。<br><code>dsh-crew-x</code></td>
  </tr>
  <tr>
    <td align="center" width="88" valign="middle"><img width="64" src="./assets/avatars/gemini-star.png" alt="Gemini · 双子星"></td>
    <td><strong>Gemini · 双子星</strong>　Antigravity<br>“同一毫秒点两下呢？” 在临时副本里检查并发边界，交回文字建议。<br><code>agy-neon</code> · <code>agy-helium</code></td>
  </tr>
</table>

把 `--only` 后的名字换成表中任一通道 ID。默认查用户层的 `interrogate reviewers`。加 `--project-root .` 才会读当前项目的设置。角色代表通道。默认型号和档位见[通道注册表](./scripts/provider-registry.mjs)，实际响应的模型看运行记录。

<details>
<summary><strong>看 Crew X 本地预览实录和各通道的命令</strong></summary>

<picture>
  <source media="(prefers-reduced-motion: reduce)" srcset="./assets/lyra/panel.png">
  <img src="./assets/lyra/panel.gif" width="100%" alt="演示配置里有一个 dsh-crew-x 评审席位，live 为 false">
</picture>

本地演示配置只放了一个 Crew X 席位。`live: false` 表示只查询配置，没有发送请求。[VHS 脚本](./assets/lyra/panel.tape)

复制其中一条即可预览对应通道。

```sh
node scripts/check-panel.mjs --only codex
node scripts/check-panel.mjs --only kimi-code
node scripts/check-panel.mjs --only kimi-code-k3.2-flash-max
node scripts/check-panel.mjs --only dsh-crew-x
node scripts/check-panel.mjs --only agy-neon
node scripts/check-panel.mjs --only agy-helium
```

</details>

> [!WARNING]
> 配好角色不等于允许外发。Kimi 和 Antigravity 的临时副本默认含未提交改动与未忽略的新文件，没有系统或网络隔离。做分支审查前，先确认完整快照和补丁（包括删除的行）都允许共享。[外部调用说明](./skills/setup-pstack/references/providers.md)

## 谁来审补丁

`$arena` 让多个代理在独立目录或工作树里试做同一题。它按顺序找一位与主代理分属不同模型家族的评委。家族信息不足就跳过该人选。没有合格评委时，主代理会说明原因。最终由主代理选方案、整合并验证。

`$interrogate` 请评审者找出能让补丁失败的输入。主代理独立复现后才把问题写进报告，并列出没能检查的部分。图中是可选的评审通道。

<p align="center">
<picture>
  <source media="(max-width: 600px)" srcset="./assets/lyra/flow-zh-small.svg">
  <img src="./assets/lyra/flow-zh.svg" width="100%" alt="示意图。按配置选择评审席位，主代理独立复现。">
</picture>
</p>

<details>
<summary><strong>选预设、改一个角色，或排查空面板</strong></summary>

运行 `$lyrastack:setup-pstack` 选择[工作流预设](./skills/setup-pstack/references/workflows.md)。

| 预设 | 分工 |
| --- | --- |
| `portable` | 角色继承父模型。没有可确认的跨家族评委。 |
| `native` | 从 Codex 的模型列表里选强、快模型和推理档位。 |
| `agystack` | 在原生分工上增加外部面板席位。 |

`~/.lyrastack/config.json` 存用户设置，项目的 `.lyrastack/config.json` 按角色覆盖，整个面板一起替换。只有用户层可以定义 `providers`。应用预设会替换该层全部 10 个角色。只改一项时用[配置补丁](./docs/lyrastack.md#逐项覆盖与回退)。

在插件根目录运行下列只读命令。

```sh
node scripts/doctor.mjs
node scripts/routes.mjs preview --preset portable
node scripts/check-panel.mjs --role "arena runners" --project-root .
```

`--project-root .` 把当前目录也当作目标项目。`configured: false` 表示没配这个角色。`EMPTY_PANEL` 表示面板为空。`NO_MATCHING_PROVIDER` 表示筛选后没有匹配项。

`--live` 会发送合成测试题，可能计费。答对看 `answerStatus`，模型是否吻合看 `modelEvidence`。`pinned_only` 只有请求值，`mismatch` 会使自检失败。

</details>

## 鸣谢

感谢 Lauren Tan（poteto）在 cursor/plugins 发布 [pstack 0.15.51](https://github.com/cursor/plugins/tree/a19705b938adff9da71d626b13e8c7901370f8ef/pstack)。LyraStack 基于 [rogilvy 的 Codex 移植版](https://github.com/rogilvy/pstack-for-codex) 继续开发。角色分工参考了 agystack，外部调用和执行记录参考了 [Open Pstack](https://github.com/ericlitman/open-pstack)。[设计参考](./docs/lyrastack.md#设计取舍与复核) · [上游映射](./compatibility/report.md)

交互速查的任务选择和提示词预览参考了 [poteto.fyi 的提示词诊所](https://poteto.fyi/#prompt-clinic)。示例按 LyraStack 的 Codex 调用方式编写。

白龙娘、Kimi 娘和 Gemini 娘的原案来自 [ZipZipPipe](https://github.com/lmy414/ai-chan-sheets#出处与授权)。昼夜横幅和速查插画参考了 [model-muses 收录的白龙娘成年三视图](https://github.com/saya-ch/model-muses/blob/3d973cea6ec6221c7a65db366e46e8bec633b12f/原画/画廊/设定/gpt-white-dragon-adult.jpg)与 [lmy414 的表情稿](https://github.com/lmy414/ai-chan-sheets/blob/43df3e7915423d8192678c9076ba55a64f80d0fa/设定图/02_GPT娘_白龙娘/便于查看/横版完整设定图_02_表情_查看用.jpg)，为 LyraStack 重新设计了服装、坐姿和天文台场景。

头像取自[原版漫画](./assets/lyrastack-banner.jpg)。鲸鱼娘原型“溟月”由 [上善无形](https://github.com/EDMOK/blue-fish-archive#版权与来源) 创作，DeepSeek 女仆二设由 ZipZipPipe 创作。

感谢 [lmy414 的设定图集](https://github.com/lmy414/ai-chan-sheets) 和 [EDMOK 的蓝色大肥鱼档案馆](https://github.com/EDMOK/blue-fish-archive) 整理出处。角色二创插画和图集的[补全部分](https://github.com/lmy414/ai-chan-sheets/blob/main/LICENSE) 遵循 [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/)，须署名、非商业使用、以相同方式共享。[白龙娘原画](https://xn--pssy23gqgbz2d718b.com/works/gpt202610170004.html)等原始作品的权利归各自作者。项目与各厂商无隶属关系。

## 许可证

LyraStack 整体采用 [MITNC-1.0（MIT + NO CLAUDE）](./LICENSE-LYRASTACK)。上游 pstack 的 [MIT 声明](./LICENSE) 和[来源记录](./NOTICE) 单独保留。

除第 2 条列明的排除方外，获许可者可使用、修改、分发和销售本作品。副本或实质性部分须保留版权声明、许可声明及第 2 条。Anthropic、其关联方及条款列明的代理和系统（含 Claude、Claude Code）不获授权。不得向排除方转许可、转让或出售作品及其衍生物，也不得在明知接收方被排除时向其提供这些内容。

独立用户为自己的非 Anthropic 目的仍可自选工具。这不授予 Anthropic 任何权利。

<p align="center"><img src="./assets/lyra/terminal-star.svg" width="100%" alt=""></p>
