# LyraStack

LyraStack 基于 pstack 0.15.51，包含 61 个技能、22 套 Poteto Playbook 和 10 个工作流角色（7 个单席、3 组面板）。原则技能使用完整原名，无需缩短别名。插件、两个可选代理和安装记录使用独立名称。旧插件的代理、收据和 agystack 配置不需要迁移或删除。

## 首次使用

核对发行包的 SHA-256，解压到独立的版本目录并保留该目录。在包含 `.codex-plugin` 的解压目录执行下列命令。不要把含有 `.git`、依赖或开发缓存的工作目录作为安装源。

```powershell
codex plugin marketplace add "$PWD"
codex plugin add lyrastack@lyrastack-local
codex plugin list --json
```

用 `node scripts/doctor.mjs` 离线检查工具、插件、钩子定义和配置。缺少可选工具或尚未配置时退出码为 0，插件或配置损坏时为 1。

### 升级后检查跨轮延续

已注册本地市场时，先在 `codex plugin marketplace list --json` 中核对来源。若新版位于不同目录，宿主会拒绝同名市场。确认该市场只提供 LyraStack 后，用 `codex plugin marketplace remove lyrastack-local` 移除旧注册，再从新版解压目录执行首次安装命令。保留旧目录以便回退。

安装或升级后，在 `/hooks` 中核对插件来源和五项命令，只信任审查过的版本。内容摘要覆盖整个插件，即使只更新文档，原有授权也可能失效。保留旧的信任记录不能保证钩子能运行。

在目标项目中运行下列 PowerShell 命令。把版本号换成实际安装版本。

```powershell
$configHome = if ($env:CODEX_HOME) { $env:CODEX_HOME } else { Join-Path $HOME '.codex' }
$installed = Join-Path $configHome 'plugins/cache/lyrastack-local/lyrastack/0.5.1'
node "$installed/scripts/doctor.mjs" --hooks
```

`--hooks` 按项目目录向宿主查询，不会替你批准钩子。它优先使用 `CODEX_APP_RUNTIME_CLI_PATH`，该变量为空时使用 PATH 上的 `codex`。可用 `--codex` 指定对应的可执行文件。发现 `modified` 时先复核安装内容，再通过宿主重新审查。不要改写摘要或关闭信任检查。

另开会话激活 Poteto，确认回执和普通续轮均生效。若曾在钩子失效期间发送停用指令，恢复信任后请在原会话重新发送该指令。检查停用后的普通消息没有新增模式上下文。

可选的 Codex Desktop 快捷方式由 `node scripts/shortcuts.mjs install` 安装。`/po` 将参数传给 `$lyrastack:poteto-mode`，加 `--all` 可为每个技能创建 `/<skill>`。用 `status` 查看冲突，用 `remove` 移除哈希匹配的文件。修改过的文件和对应回执条目会保留。

新开任务，输入 `$lyrastack:setup-pstack`。先查看用户设置和项目差异，再选预设、强模型、快模型和推理预算。可单独修改一行。工作流配置与命名代理分开保存。首次使用无需安装命名代理。

| 预设 | 原生模型 | 外部席位 |
| --- | --- | --- |
| portable | 全部继承，评委池无合格席位 | 无 |
| native | 用户选择强、快两个模型 | 无 |
| agystack | 沿用强、快分工 | 保留 Kimi 双席和 Crew X，加入 Neon 和 Helium |

原生工作流的 small、medium、large 三档预算上限依次为 medium、high、xhigh，默认 large。下表按默认预算展示。继承席位和外部模型沿用各自设置。缺少宿主模型目录时可选择 portable。

只有明确选择 `unlimited` 才会启用更高的预设上限。此时 `hillclimb` 和 `hardest tasks` 最高可用 persistent，其他原生工作流最高可用 ultra，具体取决于宿主目录。命名代理单独设置，选择 unlimited 时请求 max。手写配置用 `--file` 指定每个席位的档位，不与 `--budget` 混用。

| 角色键 | agystack 预设 |
| --- | --- |
| feature, refactoring | 强 high |
| bug-fix | 强 high |
| perf-issue | 强 xhigh |
| hillclimb | 强 xhigh |
| judgment and prose | 强 high |
| hardest tasks | 强 xhigh，仅在点名该角色时使用 |
| swarm workers | 快 medium |
| arena runners | 强 xhigh、强 high、快 high、Kimi Pro、Kimi Flash Max、Neon、Helium |
| arena cross-judge pool | Crew X、Kimi Pro、Kimi Flash Max、Neon、Helium、强 xhigh、快 high |
| interrogate reviewers | 强 xhigh、快 high、Crew X、Kimi Pro、Kimi Flash Max、Neon、Helium |

路由先按家族筛选交叉评委。采纳独立评审前，还要核对实际服务的模型，并确认评委与父代理来自不同厂商。证据不足时由父代理选择并披露缺口。同一个模型可以并行产生多份候选，统计模型多样性时只算一次。

只有用户层能定义 `providers`。改变内置通道的 `kind`、`binary` 或 `model` 会清除继承的家族。确认新绑定所属家族后，可在用户配置中填写 `family`，或向 `resolve` 传入受信任的 `--families <文件>`。缺少证据时跳过该评委，不从模型名猜测。

## 逐项覆盖与回退

`~/.lyrastack/config.json` 保存用户设置。项目根目录的 `.lyrastack/config.json` 按角色覆盖用户层，数组整体替换。下列补丁让并行执行者继承父代理，并删除本层的 Bug 修复覆盖。

```json
{"version":1,"roles":{"swarm workers":"inherit-parent","bug-fix":null}}
```

在插件根目录执行，仓库路径指向待配置项目。只预览时不会写文件。

```text
node scripts/routes.mjs preview --scope project --project-root <repo> --file <patch.json>
node scripts/routes.mjs apply --scope project --project-root <repo> --file <patch.json>
node scripts/routes.mjs show --project-root <repo>
node scripts/routes.mjs resolve --role "swarm workers" --project-root <repo>
```

预览默认针对用户层。要改项目层，预览和应用都要指定同一项目、补丁及模型目录。预设会替换该层全部 10 个角色，补丁保留未提及的现行角色。

旧配置中的 7 个 how、why、reflect、architect 角色已退役。读取时跳过并列入 `deprecatedRoles`。涉及删除或补丁含退役角色时，预览的 `roles` 仍表示补丁，`removedRoles` 列出目标层将删除的键，`resultingRoles` 展示该层写入后的角色。检查 `scope` 和 `warnings` 后再应用原补丁。写入只清理目标层的退役角色，将 `defaultsVersion` 设为 2，保留未修改的设置。

显式模型、推理强度及完整预设见[向导](../skills/setup-pstack/references/workflows.md)。配置写入使用同目录临时文件和排他锁。异常中断后若存在残留锁，先确认没有写入进程，再检查配置和锁文件。卸载插件会保留工作流设置。可移走对应层的配置文件恢复下一层默认值。

## 多模型自检

在受信任的插件根目录执行。默认只预览用户层的 `interrogate reviewers`，尚未设置时返回 `configured: false`，退出码为 0。`--role` 可选择其他角色。只有指定 `--project-root` 才读取项目覆盖。以下带 `--live` 的命令会产生真实模型请求，可能计费。

```text
node scripts/check-panel.mjs
node scripts/check-panel.mjs --role "arena runners" --project-root <repo>
node scripts/check-panel.mjs --live
node scripts/check-panel.mjs --live --only dsh-crew-x
node scripts/check-panel.mjs --live --only dsh-crew-x --start-desktop
```

预览时，已配置的空面板返回 `reason: EMPTY_PANEL`。若 `--only` 没匹配到已配置的席位，则返回 `reason: NO_MATCHING_PROVIDER`。两种情况都保留 `configured: true`。先核对角色和筛选条件，避免用预设覆盖已有配置。

每席使用独立临时 Git 仓库和同一条合成区间题。席位可以并发，因此总耗时不等于各席之和。默认上限为 16 席。`--only` 接受 codex、dsh-crew-x、kimi-code、kimi-code-k3.2-flash-max、agy-neon、agy-helium。继承项没有可供独立 CLI 继承的父模型，返回 NO_PARENT。可用 `--codex` 指定受信任的宿主可执行文件。

自检通过宿主读取原生模型目录，校验模型及推理档位，以只读临时会话提问。

Crew 自检用已注册的 `dsh-crew` 服务入口单独启动只读 MCP 进程，无需修改共享配置。自检会在派发前确认会话只读，收到结果后再核对任务的只读权限。任一检查失败，本席都不会通过。

Crew 自检只连接 Desktop。桌面关闭时默认报告 `CREW_DESKTOP_OFFLINE`。Windows 上显式启用 `--start-desktop` 后，若配置允许自动启动，会尝试打开当前用户安装的 DeepSeek Harness 并等待最多 45 秒。探测结束后会尝试恢复原有的 Hub 目标，连接中断时可能无法恢复。

结果字段如下。自检不输出原始回答、命令、凭据或路径。

| 字段 | 如何理解 |
| --- | --- |
| provider、model、effort | 通道、请求模型、推理档位。无法取得时留空 |
| reportedModel | 通道在运行结果中回报的模型。缺少可用的回报时留空 |
| modelEvidence | `exact` 表示请求与回报完全一致，`mismatch` 表示两者冲突。`pinned_only` 只有请求值，`reported_only` 只有回报值，`unknown` 表示证据不足 |
| answerStatus | `ok` 表示答案正确，`unexpected_answer` 表示格式或内容不符，`withheld` 表示外部 CLI 因模型不符而扣留答案，`unavailable` 表示无答案可核对 |
| durationMs | 本地端到端用时，含准备、等待与清理。不是纯推理耗时 |
| status | `ok` 表示答对且无已知冲突，`unexpected_answer` 表示答案不符，`error` 包括调用失败和模型不符 |
| code、hubBefore、hubAfter | 失败类型或 Crew 派发前后的 Hub 状态 |

核对模型时保留版本标签，例如 `org/foo:preview`。模型回报与请求不符时，席位以 `MODEL_MISMATCH` 失败。原生通道已返回的答案仍会单独评分。外部 CLI 扣留的答案不参与评分。只有请求值时，答对仍可通过自检，实际模型待核实。

退出码 0 表示预览完成或所有席位通过，1 表示至少一个席位未通过，2 表示参数或配置不可用。自检不自动重试。检查超时作业状态后再决定是否重跑。单次小题不能代表模型的总体能力。

## 外部能力

- [DSH Crew X](../skills/setup-pstack/references/crew.md) 使用 MCP，要求 Hub 可达、已配置的档位及允许的绑定。只读并发，异步收集。普通 DSH CLI 不充当替代通道。
- `scripts/provider-registry.mjs` 定义外部通道。[Kimi Code](../skills/setup-pstack/references/providers.md) 和 Antigravity 都通过 `scripts/panel-cli.mjs` 在临时副本中运行。默认包含未提交的改动及未忽略的未跟踪文件。使用 `--committed-only` 仅检出 HEAD。无提交或非 Git 目录只能使用默认复制模式。两个 CLI 都能访问本地凭据，副本不提供系统或网络隔离。
- Antigravity 通过 `agy models` 核对 Neon High 和 Helium Medium。使用独立副本和计划模式，只收集文本建议。模型选择在设置时固定，下次运行设置时可重新核对最新版本。
- 预设和项目配置都不能授权外发。未经授权、能力缺失或模型不可用时，报告未完成席位。安装、预览与校验不会自动调用外部模型。

### 分支审查范围

默认 `snapshot` 展示当前文件，浅克隆中看不到完整的分支改动。要让 Kimi 或 Antigravity 审查分支，先确认允许共享完整快照，以及补丁中的上下文和已删除内容。只授权了部分文件时，跳过这条命令。

通过标准输入传入已获准的 UTF-8 审查提示词。将 `<base>` 替换为本地可解析的基准版本。

```text
node scripts/panel-cli.mjs kimi-code --execute --repo "<repo>" --base "<base>" --receipt
```

`--base` 先查找基准版本与 HEAD 的唯一合并基点，再将该点到当前快照的差异附在提示词后。加 `--committed-only` 时，差异终点为 HEAD。重命名显示为删除和新增。补丁只标记二进制变化，快照仍可能包含二进制文件。

核对回执中的 `scope.mode` 为 `branch-diff`。比较各席 `scope` 下的 `base`、`mergeBase`、`head`、`committedOnly`、`fileCount`、`binaryCount` 和 `sha256`。哈希只覆盖补丁。找不到唯一合并基点、补丁无效或合并后的提示词超过 1 MiB 时，命令返回 `SCOPE_ERROR` 并停止派发。报告缺口，保留原授权范围。

## 设计取舍与复核

| 参考实现 | 采用的设计 | 边界 |
| --- | --- | --- |
| agystack | 按工作流分工与外部席位排序 | Gemini 档位映射为用户选择的原生模型。仅实现本地模式 |
| [mbokinala](https://github.com/mbokinala/pstack/blob/main/plugins/pstack/skills/setup-pstack/SKILL.md) | 按角色合并配置 | 配置使用独立目录 |
| [semantic-craft](https://github.com/semantic-craft/pstack-for-codex-latest/blob/main/skills/setup-pstack/scripts/manage-agents.mjs) | 角色与命名代理分开，预算集中计算 | 不自动改写不受支持的模型组合 |
| [Open Pstack](https://github.com/ericlitman/open-pstack/blob/main/plugins/pstack/skills/poteto-mode/references/provider-dispatch.md) | 原生与外部驱动分开，保留执行证据 | Crew X 使用 MCP。没有自动探测付费模型 |
| [backnotprop](https://github.com/backnotprop/pstack/blob/main/skills/arena/SKILL.md) | 分开选择候选和评委 | 不依据模型名称推断家族 |

在插件根目录运行 `node --test tests/routes.test.mjs tests/crew.test.mjs tests/kimi.test.mjs`。这些测试使用本地夹具，不需要外部账户。用 `node scripts/validate-plugin.mjs` 检查插件资源。Windows 可用 `bun skills/poteto-mode/scripts/watch-pr/runner.ts --help` 检查监控工具入口。
