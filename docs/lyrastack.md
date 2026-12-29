# LyraStack

LyraStack 基于 pstack 0.15.51，包含 61 个技能、22 套 Poteto Playbook 和 10 个工作流角色（7 个单席、3 组面板）。原则技能使用完整原名，无需缩短别名。插件、两个可选代理和安装记录使用独立名称。旧插件的代理、收据和 agystack 配置不需要迁移或删除。

## 首次使用

在受信任的本地仓库根目录执行下列命令。安装到日常环境前，先在插件管理页停用旧版，避免两个插件同时响应简写和钩子。切回旧版时反向操作。

```powershell
codex plugin marketplace add "$PWD"
codex plugin add lyrastack@lyrastack-local
codex plugin list --json
```

先用 `node scripts/doctor.mjs` 只读检查工具、插件、钩子和配置。缺少可选工具或尚未配置时退出码为 0，插件或配置损坏时为 1。

可选的 Codex Desktop 快捷方式由 `node scripts/shortcuts.mjs install` 安装。`/po` 将参数传给 `$lyrastack:poteto-mode`，加 `--all` 可为每个技能创建 `/<skill>`。用 `status` 查看冲突，用 `remove` 移除哈希匹配的文件。修改过的文件和对应回执条目会保留。

新开任务，输入 `$lyrastack:setup-pstack`。先查看用户设置和项目差异，再选预设、强模型、快模型和推理预算。可单独修改一行。工作流配置与命名代理分开保存。首次使用无需安装命名代理。

| 预设 | 原生模型 | 外部席位 |
| --- | --- | --- |
| portable | 全部继承，评委池无合格席位 | 无 |
| native | 用户选择强、快两个模型 | 无 |
| agystack | 沿用强、快分工 | 保留 Kimi 双席和 Crew X，加入 Neon 和 Helium |

预算从小到大对应 medium、high、xhigh、max。下表按大预算展示。具体组合须经当前宿主目录验证。若模型不支持某档，用户可显式修改。缺少模型目录时可选择 portable。

| 角色键 | agystack 预设 |
| --- | --- |
| feature, refactoring | 强 high |
| bug-fix | 强 high |
| perf-issue | 强 xhigh |
| hillclimb | 强 xhigh |
| judgment and prose | 强 high |
| hardest tasks | 强 xhigh |
| swarm workers | 快 medium |
| arena runners | 强 xhigh、强 high、快 high、Kimi Pro、Kimi Flash Max、Neon、Helium |
| arena cross-judge pool | Crew X、Kimi Pro、Kimi Flash Max、Neon、Helium、强 xhigh、快 high |
| interrogate reviewers | 强 xhigh、快 high、Crew X、Kimi Pro、Kimi Flash Max、Neon、Helium |

评委池按顺序只选一名可确认与父代理不同家族的评委。父代理家族不可见时跳过独立评审，交由父代理选择并披露缺口。执行者可以并行产生多份候选。配置只表达请求，实际派发由技能和宿主完成。

## 逐项覆盖与回退

`~/.lyrastack/config.json` 保存用户设置。项目根目录的 `.lyrastack/config.json` 按角色覆盖用户层，数组整体替换。下列补丁让并行执行者继承父代理，并删除本层的 Bug 修复覆盖。

```json
{"version":1,"roles":{"swarm workers":"inherit-parent","bug-fix":null}}
```

在插件根目录执行，仓库路径指向待配置项目。只预览时不会写文件。

```text
node scripts/routes.mjs preview --preset portable
node scripts/routes.mjs apply --scope project --project-root <repo> --file <patch.json>
node scripts/routes.mjs show --project-root <repo>
node scripts/routes.mjs resolve --role "swarm workers" --project-root <repo>
```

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

每席使用独立临时 Git 仓库和同一条合成区间题。席位可以并发，因此总耗时不等于各席之和。默认上限为 16 席。`--only` 接受 codex、dsh-crew-x、kimi-code、kimi-code-k3.2-flash-max、agy-neon、agy-helium。继承项没有可供独立 CLI 继承的父模型，返回 NO_PARENT。可用 `--codex` 指定受信任的宿主可执行文件。

自检通过宿主读取原生模型目录，校验模型及推理档位，以只读临时会话提问。Crew 使用注册的只读 MCP，限定当前连接的目标为 Desktop。桌面关闭时默认报告 CREW_DESKTOP_OFFLINE。Windows 上显式启用 `--start-desktop` 后，若配置允许自动启动，会尝试打开当前用户安装的 DeepSeek Harness 并等待最多 45 秒。探测结束后会尝试恢复原有的 Hub 目标，连接中断时可能无法恢复。

结果字段如下。自检不输出原始回答、命令、凭据或路径。

| 字段 | 如何理解 |
| --- | --- |
| provider、model、effort | 通道、请求模型、推理档位。无法取得时留空 |
| reportedModel | 运行时元数据报告的模型。空值表示缺少独立证据 |
| durationMs | 本地端到端用时，含准备、等待与清理。不是纯推理耗时 |
| status | ok 为答案匹配，unexpected_answer 为已应答但格式或内容不符，error 为调用失败 |
| code、hubBefore、hubAfter | 失败类型或 Crew 派发前后的 Hub 状态 |

退出码 0 表示预览完成或全部回答通过，1 表示至少一个席位未通过，2 表示参数或配置不可用。自检不自动重试。检查超时作业状态后再决定是否重跑。单次小题不能代表模型的总体能力。

## 外部能力

- [DSH Crew X](../skills/setup-pstack/references/crew.md) 使用 MCP，要求 Hub 可达、已配置的档位及允许的绑定。只读并发，异步收集。普通 DSH CLI 不充当替代通道。
- `scripts/provider-registry.mjs` 定义外部通道。[Kimi Code](../skills/setup-pstack/references/providers.md) 和 Antigravity 都通过 `scripts/panel-cli.mjs` 在临时副本中运行。默认包含未提交的改动及未忽略的未跟踪文件。使用 `--committed-only` 仅检出 HEAD。无提交或非 Git 目录只能使用默认复制模式。两个 CLI 都能访问本地凭据，副本不提供系统或网络隔离。
- Antigravity 通过 `agy models` 核对 Neon High 和 Helium Medium。使用独立副本和计划模式，只收集文本建议。模型选择在设置时固定，下次运行设置时可重新核对最新版本。
- 预设和项目配置都不能授权外发。未经授权、能力缺失或模型不可用时，报告未完成席位。安装、预览与校验不会自动调用外部模型。

## 设计取舍与复核

| 参考实现 | 采用的设计 | 边界 |
| --- | --- | --- |
| agystack | 按工作流分工与外部席位排序 | Gemini 档位映射为用户选择的原生模型。仅实现本地模式 |
| [mbokinala](https://github.com/mbokinala/pstack/blob/main/plugins/pstack/skills/setup-pstack/SKILL.md) | 按角色合并配置 | 配置使用独立目录 |
| [semantic-craft](https://github.com/semantic-craft/pstack-for-codex-latest/blob/main/skills/setup-pstack/scripts/manage-agents.mjs) | 角色与命名代理分开，预算集中计算 | 不自动改写不受支持的模型组合 |
| [Open Pstack](https://github.com/ericlitman/open-pstack/blob/main/plugins/pstack/skills/poteto-mode/references/provider-dispatch.md) | 原生与外部驱动分开，保留执行证据 | Crew X 使用 MCP。没有自动探测付费模型 |
| [backnotprop](https://github.com/backnotprop/pstack/blob/main/skills/arena/SKILL.md) | 分开选择候选和评委 | 不依据模型名称推断家族 |

在插件根目录运行 `node --test tests/routes.test.mjs tests/crew.test.mjs tests/kimi.test.mjs`。这些测试使用本地夹具，不需要外部账户。用 `node scripts/validate-plugin.mjs` 检查插件资源。Windows 可用 `bun skills/poteto-mode/scripts/watch-pr/runner.ts --help` 检查监控工具入口。
