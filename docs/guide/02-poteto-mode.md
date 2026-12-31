# Route work through `$poteto-mode`

`$poteto-mode` matches the request to one of 22 playbooks and tracks the selected steps. It invokes other skills only when those steps need them.

![A dispatcher routes robots toward bug fix, feature, and investigation gates.](./images/router.jpg)

## Give it an outcome

State the goal, known constraints, and a checkable finish condition:

```text
$poteto-mode users receive two notifications after a retry. Reproduce it, fix the root cause, and verify one notification remains.
```

Use `new task` when the subject changes:

```text
$poteto-mode new task. Explain why the cache survives logout. Do not edit code.
```

The second prompt routes to a read-only investigation because the authority boundary forbids edits.

A useful prompt has an outcome, a finish check, relevant evidence, constraints, and a clear scope. You do not need to prescribe the implementation. If the source report is noisy, ask Poteto Mode to restate the issue before it proposes work.

Short follow-ups such as `continue` work when the active task is clear. Use `new task` when the subject changes. Use `$poteto-help` when you want a prompt drafted without starting the task.

## Improve a prompt without starting work

Use `$in-your-own-words` for a plain restatement of a noisy report. Use `$sharpen` to add the raw materials, methods, and outside checks an expert would need, then return a revised prompt without executing it. Review that prompt before sending it as a new request.

## Understand session state

Start your request with `$poteto-mode`, `$lyrastack:poteto-mode`, or the Codex skill chip. With attachments, the hook reads the request after the app's file list, notice, and `## My request:` heading. It ignores mentions in file names.

You can put a command before either label or the chip. English commands ignore case and require whitespace before the label or chip. Use `use`, `run`, `please use`, `please run`, `apply`, `enable`, `activate`, or `start`. Chinese commands can touch the label or chip directly. Use `用`, `使用`, `请用`, `请使用`, `启用`, or `开启`.

For example, `用$poteto-mode 写个教程` starts the mode. In `用 $poteto-mode，作为例子写教程`, the label is the example. After a command and label, the phrases `作为例子`, `作为示例`, and `as an example` leave the mode unchanged. A single comma or colon immediately after the label also works. Quoted examples and casual mentions do not activate the mode.

The chip serializes as a Markdown link with either exact label and a normalized absolute local path ending in `/skills/poteto-mode/SKILL.md`. Windows drive paths may include doubled backslashes in the chip. Leave a space or newline between a chip and the task. Plain labels also accept punctuation such as a comma or colon.

The explicit invocation always applies to the current turn. Trusted hooks can persist Poteto Mode for later turns in the same session. The hook state is keyed by session and project, expires, and does not authorize new actions.

When hook trust or stable session context is unavailable, the mode reports `current-turn-only`. Invoke `$poteto-mode` again on a later turn. Do not assume that a prior activation survived a resume or compaction without a healthy receipt.

To turn off the mode for this session, send this command alone as plain text.

```text
disable $poteto-mode
```

You can also send `disable $lyrastack:poteto-mode`. Either command ignores case and accepts a final `.` or `!`. A linked chip or extra words prevent the opt-out.

### Request a verification line

Set `require_verification` to `true` in your user `~/.lyrastack/config.json`. In an active session, Stop can ask once for a result or an explanation of a skipped check. Start the note with `Verification:`, `Verification.`, `验证：` or `验证。`, or use a `Verification` or `验证` heading. Empty labels, quoted examples and placeholders such as `TODO` do not count. The reminder checks text only. Remove the key to turn it off. Invalid JSON disables session hooks until you repair it.

### Check Windows hook failures

After installation or an upgrade, review the source and all five LyraStack commands in `/hooks`. Even a documentation change can invalidate approval for the bundle. Run `node "<installed-plugin-root>/scripts/doctor.mjs" --hooks` from your project. Use `--codex <binary>` to select the Desktop runtime explicitly. The check queries the project directory and never grants approval. A loaded thread can still report trusted declarations when the bundle has changed.

If the check reports `modified`, inspect the installed files before approving the new version. Start a fresh session and select Poteto Mode at the beginning of the request. Check for `Poteto sticky receipt`. A plain follow-up should receive `Poteto Mode is active for this session`. Send the disable phrase above on its own and verify that the next follow-up receives no new mode context. Repeat any disable request sent while hooks were blocked in its original session after restoring trust.

The Windows hooks launch Node directly from PowerShell. If a hook fails, the exit code identifies the stage to check.

| Exit code | What to check |
| --- | --- |
| 10 | The host did not supply `PLUGIN_ROOT`. |
| 11 | PowerShell could not start `node.exe`. Check the desktop process's PATH. |
| 12 | The host did not supply `PLUGIN_DATA`. |
| 13 | Hook input could not be read or lacked a valid session ID or working directory. |
| 14 | The hook could not process the event. Check plugin data access and bundled resources. |

If the host reports failure without an exit code, check hook trust, dispatch and timeout information. Report only the event name, plugin version, status, duration and exit code if available. Omit prompts, paths, session IDs and raw logs.

## Isolate parallel writers

Codex agents can share a filesystem. Before parallel writes, give each agent exclusive files, a separate worktree, or a separate output directory. If none is safe, ask Poteto Mode to run serially.

```text
$poteto-mode compare two parser designs. Put each disposable candidate in its own output directory. Do not edit production code.
```

The parent integrates the winner and runs the authoritative checks.

## Expect visible fallbacks

A playbook declares what happens when a custom profile, subagent, connector, control tool, or history API is unavailable. The common fallbacks are sequential parent work, a generic agent with a portable prompt, a labeled partial result, or a closed stop. Poteto Mode does not silently drop a lane.

Next: [Understand the code](./03-understand.md).

Use [`$poteto-help`](../../skills/poteto-help/SKILL.md) for a usage question. Cross-turn activation requires the trusted session receipt. Installation and casual mentions do not activate the mode.
