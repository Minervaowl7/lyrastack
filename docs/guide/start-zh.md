# LyraStack 中文入门

在终端安装插件，确认列表中出现 `lyrastack@lyrastack-local`。

```sh
codex plugin marketplace add https://github.com/Minervaowl7/lyrastack
codex plugin add lyrastack@lyrastack-local
codex plugin list --json
```

打开新会话。只记一个入口即可。在消息开头写 `$lyrastack:poteto-mode`，再说清目标和权限。下表给出几个例子。

| 想做的事 | 可以直接发送的请求 |
| --- | --- |
| 读代码 | `$lyrastack:poteto-mode 只读追踪这个报错，列出调用路径和证据。` |
| 找遗漏 | `$lyrastack:poteto-mode 只审查本地改动，列出缺少的回归测试。` |
| 修问题 | `$lyrastack:poteto-mode 先复现再修复，跑完相关测试，保留在本地。` |

所有技能都保留显式调用。只想做一次范围分析，可以直接用 `$lyrastack:blast-radius`。要查其他技能，打开[中文速查页](../quick-reference/index.html)。

## 检查跨轮状态

安装或升级后，在 `/hooks` 中逐一核对五项命令的来源和内容。只信任你已经审查过的版本。首次启用时检查是否出现 `Poteto sticky receipt`。下一条消息无需重复技能名。要停用，请单独发送以下一行。

```text
disable $poteto-mode
```

如果只在当前轮生效，请[检查安装副本和钩子信任](../lyrastack.md#升级后检查跨轮延续)。用户配置 JSON 损坏时，钩子暂停工作。修复配置后再激活。

若需要验证提醒，在用户配置 `~/.lyrastack/config.json` 中加入 `"require_verification": true`，保留原有字段。默认关闭。开启后，活跃会话里的 Stop 钩子最多提醒一次。用“验证：”“验证。”“Verification:”或“Verification.”开头，或在“验证”“Verification”标题下写明结果或未运行的原因。空标题、引用示例和“待补”等占位文字不算。钩子只检查文字，测试是否通过仍需查看实际输出。

## 验证开发副本

在仓库根目录运行 `npm run test:installed`，检查临时安装、信任变更和卸载。运行 `npm run test:runtime` 可在同样的临时安装中验证多轮对话和子代理。测试使用真实 CLI 和本机模拟的模型响应，不需要模型密钥。测试结果不能用来判断线上模型能否自主选择合适的技能。
