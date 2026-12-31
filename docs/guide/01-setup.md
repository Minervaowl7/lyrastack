# Set up LyraStack

This tutorial installs the plugin, checks skill discovery, and runs one representative skill.

## Install the marketplace

Run these commands to install LyraStack from GitHub.

```bash
codex plugin marketplace add https://github.com/Minervaowl7/lyrastack
codex plugin add lyrastack@lyrastack-local
codex plugin list --json
```

For development, pass the absolute checkout path to `codex plugin marketplace add`. Start a new Codex task after installation so the task receives the refreshed skill catalog.

Check your installed version with `codex --version`. `codex plugin list --json` reports installation, not prompt-time dispatch. The prompt below checks discovery in a fresh task; the automated release smoke checks catalog files in the installed artifact. Run `npm run test:runtime` from a source checkout to exercise the installed plugin with a local Responses fixture. This checks real CLI turns, hook delivery, subagent dispatch and structured output without remote inference. The manual Installed runtime workflow runs the smoke test and these turns on Linux, Windows and macOS.

## Check the installation and routes

From the plugin root, use Node.js 22.18 or later. These commands leave files unchanged and send no model requests.

```bash
node scripts/doctor.mjs
node scripts/routes.mjs preview --preset portable
node scripts/check-panel.mjs
node scripts/check-panel.mjs --role "arena runners" --project-root .
```

Doctor checks the plugin, tools and both settings layers. A missing optional tool is a warning. Panel preview reads only user settings unless you pass `--project-root`. It defaults to `interrogate reviewers`. An absent role returns `configured: false`. An explicitly empty panel returns `EMPTY_PANEL`. If the filter excludes every seat, you see `NO_MATCHING_PROVIDER`. Both cases keep `configured: true`.

Review the [workflow settings](../../skills/setup-pstack/references/workflows.md) before applying a preset. Preview the same scope you plan to write. Check `removedRoles` for keys the write will remove. Reads ignore retired roles. Applying settings removes them only in the selected scope. To replace all ten active roles with parent inheritance for your account, run `node scripts/routes.mjs apply --scope user --preset portable`.

## Runtime choices

Use `$lyrastack:poteto-mode` as a single entry point for routine tasks. For a read-only trace, request one explicitly or invoke `$how`. All skills still require explicit invocation.

Keep optional MCP integrations such as DSH Crew in the parent configuration. The comment auditor turns off apps, plugins and permission requests. Check the effective sandbox and inherited MCP access before assigning sensitive work. An agent profile alone cannot guarantee connector isolation.

Use the session receipt to check sticky mode. A terminal status line cannot establish that a particular project has a current trusted hook receipt. LyraStack leaves status line settings unchanged.

## Optional Desktop shortcuts

Run `node scripts/shortcuts.mjs install` to add `po.md` under `~/.codex/prompts`. In Codex Desktop, `/po` forwards your arguments to `$lyrastack:poteto-mode`. Add `--all` to install `/<skill>` prompts for all skills. Use `--prompts-dir <dir>` for a different directory.

`node scripts/shortcuts.mjs status` reports installed, modified, missing and conflicting files without writing. `node scripts/shortcuts.mjs remove` deletes only files whose SHA-256 matches `lyrastack-shortcuts.receipt.json`. Modified files keep their receipt entries. Unowned files stay untouched.

## Check one skill

Open a repository and ask for a read-only trace:

```text
$how explain how this repository validates plugin metadata.
```

Codex resolves `$how` to the installed `lyrastack` namespace. The response should cite code paths and separate observed behavior from inference.

## Install optional agent profiles

The plugin works without custom profiles. To add them, run:

```text
$setup-pstack install the LyraStack agents for this project.
```

Choose `project` or `user` scope when asked. Project scope writes `.codex/agents/*.toml`. User scope writes `~/.codex/agents/*.toml`. Setup scans both locations for duplicate agent names and refuses to overwrite unowned files.

You can ask each profile to inherit the parent model. To request an explicit model, provide both the model and `reasoning_effort`. Setup writes that pair only when a supported live model list proves it. If the model list is unavailable, setup records `unverified-inheritance` and omits both fields.

The result includes the written paths, receipt path, hashes, and configuration status. New profiles apply to agents spawned after installation.

## Remove or upgrade owned profiles

Invoke `$setup-pstack` with an explicit action and scope:

```text
$setup-pstack inspect the project profiles and their receipt.
$setup-pstack upgrade the project profiles.
$setup-pstack uninstall the project profiles.
```

Upgrade and uninstall touch only receipted files whose current hashes still match. A changed or relocated file produces `review-required` and remains untouched.

New profiles inherit the parent model by default. For a requested budget, choose small (`medium`), medium (`high`) or large (`xhigh`). Only an explicit unlimited request selects `max` for a named profile. [Workflow budgets](../../skills/setup-pstack/references/workflows.md) apply separately. Setup checks each pair against the host catalog. The profile records a request and cannot identify the model that served a later agent.

The plugin does not require custom profiles. With no verified profile, roles inherit the parent model. Invoke `$poteto-help` if you want help selecting a budget or deciding whether profile setup is useful.

Next: [Route work through `$poteto-mode`](./02-poteto-mode.md).
