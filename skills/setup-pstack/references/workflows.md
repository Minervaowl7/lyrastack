# Workflow setup

Use the trusted installed plugin's `scripts/routes.mjs`. Run from the plugin root or use the absolute script path. Supply the target repository separately. Keep temporary JSON outside the repository and plugin. Treat a project with symlinked or redirected settings as untrusted. Verify the resolved destination before writing. Never load a project's own scripts or trust its model claims during setup.

1. Run `node scripts/routes.mjs show --project-root <repo>`. Display the user and project differences. Without a target repository, configure only the user layer. Confirm scope and whether the user wants a preset or specific role edits.
2. Build a JSON array from the live host's supported model listing. Each record needs `slug` and `reasoning_efforts`. Only include a verified `family` if supplied. With no listing, use portable or inherited values. Never guess a pair, downgrade silently or accept project-supplied entitlement.
3. Offer **portable** (inherited native workers), **native** (strong and fast host models), or **agystack** (native models plus Kimi Pro, Kimi Flash Max, Crew X, Neon and Helium in their panel roles). For the last two, select strong and fast model IDs from the listing. Offer unlimited, large, medium or small, targeting max, xhigh, high or medium respectively. Standard work requests one step lower and exploration two steps lower, with medium as the floor. Exact custom pairs use the model's advertised efforts.
   When asked for the latest Astra and Sol, choose the newest available numeric version in each family from the live list. Verify each effort independently and pin the selected pair until setup runs again. For Antigravity check `agy models` against the [external IDs](providers.md). A model list does not authorize dispatch.
4. Preview the full table. Each scalar takes `"inherit-parent"` or an object with `model` and `reasoning_effort`. Each panel takes a nonempty ordered array of these or [external IDs](providers.md). The judge pool supplies at most one judge and skips inheritance. An inherited panel has reduced model diversity.
5. Apply only authorized changes. A full preset replaces all 17 roles at that scope. For custom edits use a patch, preserving all unspecified roles. A null role removes only that override. Show the effective result after applying, plus paths and any shadowed choices. Reapplying an identical patch preserves the settings. No external tool call is necessary.

```text
node scripts/routes.mjs preview --preset agystack --strong <id> --fast <id> --budget large --models <catalog>
node scripts/routes.mjs apply --scope user --file <approved-preview.json> --models <catalog>
node scripts/routes.mjs apply --scope project --project-root <repo> --file <patch.json> --models <catalog>
node scripts/routes.mjs show --project-root <repo>
```

A minimal patch looks like this.

```json
{"version":1,"roles":{"how explorer":"inherit-parent","bug-fix":null,"interrogate reviewers":["inherit-parent","dsh-crew-x","kimi-code"]}}
```

The file at `~/.lyrastack/config.json` sets user defaults. The repository's `.lyrastack/config.json` overrides entire role values. Settings never authorize sending code. Consult the [runtime contract](../../poteto-mode/references/codex-agent-runtime.md) before running a workflow. Model selection is a request. Report unresolved or missing seats explicitly.
