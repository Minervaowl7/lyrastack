<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./assets/hero-dark.svg">
  <source media="(prefers-color-scheme: light)" srcset="./assets/hero-light.svg">
  <img alt="LyraStack — Codex-Native pstack Multi-Model Harness" src="./assets/hero-dark.svg" width="100%">
</picture>

<br/>

<img src="./assets/lyrastack-banner.jpg" alt="LyraStack: pstack x Codex — Multi-Model Harness linking ChatGPT Dragon, Kimi, DeepSeek Whale Maid, and Gemini" width="100%" />

<p>
  <strong>Codex port of <code>pstack</code> with 61 explicit skills, 22 Poteto playbooks, and 10-role multi-model routing.</strong>
</p>

<p>
  <a href="./.codex-plugin/plugin.json"><img src="https://img.shields.io/badge/LyraStack-v0.2.1-ffd43b?style=flat-square&labelColor=0f172a" alt="Version v0.2.1"></a>
  <a href="./UPSTREAM.md"><img src="https://img.shields.io/badge/pstack-0.15.51-22d3ee?style=flat-square&labelColor=0f172a" alt="Upstream pstack 0.15.51"></a>
  <a href="./skills/"><img src="https://img.shields.io/badge/Skills-61%20%C2%B7%2022%20Playbooks-2dd4bf?style=flat-square&labelColor=0f172a" alt="61 Skills and 22 Playbooks"></a>
  <a href="./scripts/routes.mjs"><img src="https://img.shields.io/badge/Roles-10%20(3%20Panels)-a855f7?style=flat-square&labelColor=0f172a" alt="10 Workflow Roles"></a>
  <a href="./package.json"><img src="https://img.shields.io/badge/Codex-Node%20%E2%89%A522.18-38bdf8?style=flat-square&labelColor=0f172a" alt="Runtime Codex CLI and Node 22.18+"></a>
  <a href="./LICENSE-LYRASTACK"><img src="https://img.shields.io/badge/License-MITNC--1.0-f59e0b?style=flat-square&labelColor=0f172a" alt="License MITNC-1.0"></a>
</p>

<p>
  <a href="./README.md">简体中文</a> ·
  <strong>English</strong> ·
  <a href="./docs/guide/README.md">10-Part Guide</a> ·
  <a href="./docs/lyrastack.md">Setup Manual (ZH)</a> ·
  <a href="./docs/codex-adaptation.md">Codex Adaptation Notes</a>
</p>

<p>
  <a href="#quick-start">Quick Start</a> ·
  <a href="#model-roster-and-harness-routing">Model Roster</a> ·
  <a href="#multi-model-architecture-and-self-check">Architecture</a> ·
  <a href="#workflows-and-skills">Workflows</a> ·
  <a href="#differences-from-upstream-pstack">Upstream Diff</a> ·
  <a href="#configuration-and-verification">Config &amp; Verify</a> ·
  <a href="#acknowledgments">Acknowledgments</a> ·
  <a href="#license">License</a>
</p>

</div>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./assets/divider-dark.svg">
  <source media="(prefers-color-scheme: light)" srcset="./assets/divider-light.svg">
  <img alt="" src="./assets/divider-dark.svg" width="100%">
</picture>

## Why LyraStack

When the same model writes a patch and reviews it, it usually misses the same bugs twice. Upstream [`pstack`](https://github.com/cursor/plugins/tree/main/pstack) enforces reproducing bugs first, settling boundaries, and verifying real output, while assuming its original host's manifest, slash commands, and runtime hooks.

LyraStack adapts `pstack 0.15.51` (643 hash-locked upstream files) into a Codex-native plugin and connects four local model channels to its review and design panels:

- All 61 skills set `allow_implicit_invocation: false` and run only when explicitly named as `$skill-name`. The parent Codex session keeps sole write, commit, push, and outbound authority.
- `scripts/routes.mjs` splits 7 single-seat roles from 3 ordered multi-model panels (`arena runners`, `arena cross-judge pool`, `interrogate reviewers`), layered through `~/.lyrastack/config.json` and `.lyrastack/config.json`.
- Codex, DSH Crew X, Kimi Code, and Antigravity run in isolated snapshots or read-only MCP sessions to propose solutions and repros, and the parent reruns repros locally before accepting findings.
- Model catalogs, reasoning efforts, and cross-family judges require live evidence. Missing tools or unknown families report explicit dropouts instead of silent substitutions.

---

## Quick Start

Two ways to install: hand one prompt to Codex, or run three commands yourself.

### For Codex / LLM Agents (Copy-Paste Prompt)

Send this prompt to Codex so it installs the plugin and runs read-only checks without making paid calls or overwriting existing profiles:

```text
Read README_EN.md, docs/guide/01-setup.md, and docs/lyrastack.md in this repository, then install LyraStack within these bounds:
1. Run `codex plugin marketplace add https://github.com/Minervaowl7/lyrastack` (or pass the local checkout's absolute path if cloned locally).
2. Run `codex plugin add lyrastack@lyrastack-local` and confirm installation with `codex plugin list --json`.
3. From the plugin root, run `node scripts/doctor.mjs`, then preview `node scripts/routes.mjs preview --preset portable` and `node scripts/check-panel.mjs` (do not pass `--live`, and do not overwrite `~/.codex/agents/` or `~/.lyrastack/config.json`).
4. Report the installed path, next steps to run `$lyrastack:setup-pstack` in a fresh task, and any hook trust confirmation required by Codex.
```

### Manual Install (3 Steps)

**1. Add the marketplace and install the plugin**

```bash
codex plugin marketplace add https://github.com/Minervaowl7/lyrastack
codex plugin add lyrastack@lyrastack-local
codex plugin list --json
```

> For a local checkout, replace the GitHub URL with the checkout's absolute path (`"$PWD"` in PowerShell). If an older `pstack` plugin is enabled, disable it first in the plugin manager so shorthands and hooks do not collide.

Run these read-only checks from the plugin root with Node.js 22.18 or later.

```bash
node scripts/doctor.mjs
node scripts/check-panel.mjs
node scripts/check-panel.mjs --role "arena runners" --project-root .
```

Doctor checks tools, manifests, hooks and both settings layers. Panel preview defaults to user-level `interrogate reviewers`. Choose another role with `--role`. Only an explicit `--project-root` adds project overrides. An unset role returns `configured: false` and exits `0`. An empty configured panel and a filter with no matches both keep `configured: true`. Check `reason` to tell them apart.

For optional Codex Desktop shortcuts, run `node scripts/shortcuts.mjs install`. The `/po` prompt forwards arguments to `$lyrastack:poteto-mode`. Add `--all` for a `/<skill>` prompt per skill. Use `status` to inspect ownership and `remove` to delete only files matching the receipt.

**2. Open a fresh Codex task and configure the 10 roles**

Start a **new task** so Codex loads the refreshed skill catalog, then run:

```text
$lyrastack:setup-pstack
```

Pick a preset (`portable`, `native`, or `agystack`), strong and fast host models, and a reasoning budget (`small` through `unlimited`). The two optional custom agent profiles (`lyrastack-poteto-agent`, `lyrastack-comment-sicko`) are stored separately and are not required on first run.

**3. Give `$poteto-mode` a concrete task**

```text
$poteto-mode this retry path writes duplicate rows. Reproduce it first, fix the root cause, and verify both modes.
```

> [!TIP]
> **Checking sticky Poteto Mode across turns.**
> All 61 skills require explicit `$skill-name` invocation; casual mentions or quoted examples never trigger them. When Codex trusts the plugin hooks, the activation turn prints `Poteto sticky receipt` and keeps the mode active in follow-up turns. Without trusted hooks, `$poteto-mode` still applies to the current turn and reports `current-turn-only`. Send `disable $poteto-mode` alone to clear session state.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./assets/divider-dark.svg">
  <source media="(prefers-color-scheme: light)" srcset="./assets/divider-light.svg">
  <img alt="" src="./assets/divider-dark.svg" width="100%">
</picture>

## Model Roster and Harness Routing

Each cable on the banner corresponds to a local driver, isolation boundary, and panel seat in this repository:

<table>
  <thead>
    <tr>
      <th align="center" width="96">Avatar</th>
      <th align="left" width="185">Persona</th>
      <th align="left" width="235">Harness &amp; Models</th>
      <th align="left" width="215">Seats &amp; Isolation</th>
      <th align="left" width="250">Trigger &amp; Probe Commands</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td align="center">
        <img src="./assets/avatars/dragon-chatgpt.png" width="76" height="76" alt="ChatGPT White Dragon" />
      </td>
      <td>
        <strong>ChatGPT White Dragon</strong><br/>
        <sub>Teal · Stable Senior</sub><br/><br/>
        <em>"Harness plugged in! Let's code!"</em>
      </td>
      <td>
        <strong>Codex Native</strong> (<code>codex</code>)<br/>
        • Strong/fast tiers: <code>deep</code> / <code>strong</code> / <code>quick</code> / <code>fast</code><br/>
        • Optional profiles: <code>lyrastack-poteto-agent</code>, <code>lyrastack-comment-sicko</code>
      </td>
      <td>
        • Covers all <strong>7 single-seat roles</strong> and native seats in all <strong>3 panels</strong><br/>
        • Exclusive paths or isolated Git worktrees; falls back to serial when isolation is unavailable
      </td>
      <td>
        <code>$poteto-mode</code><br/>
        <code>$architect</code> · <code>$tdd</code><br/>
        <code>node scripts/check-panel.mjs --live --only codex</code>
      </td>
    </tr>
    <tr>
      <td align="center">
        <img src="./assets/avatars/kimi-flute.png" width="76" height="76" alt="Kimi Flute" />
      </td>
      <td>
        <strong>Kimi-chan</strong><br/>
        <sub>Moonlight Gold · Endless Scrolls</sub><br/><br/>
        <em>"Long context ready, leave it to me!"</em>
      </td>
      <td>
        <strong>Kimi Code CLI</strong><br/>
        • <code>kimi-code</code> → <code>kimi-code/k3.1-pro</code><br/>
        • <code>kimi-code-k3.2-flash-max</code> → <code>kimi-code/k3.2-flash</code> (<code>effort: max</code>)
      </td>
      <td>
        • Panels: <code>arena runners</code>, <code>arena cross-judge pool</code>, <code>interrogate reviewers</code><br/>
        • <code>scripts/panel-cli.mjs</code> clones a detached HEAD with <code>origin</code> removed; text proposals only
      </td>
      <td>
        <code>$arena</code> · <code>$interrogate</code><br/>
        <code>node scripts/check-panel.mjs --live --only kimi-code</code><br/>
        <code>--only kimi-code-k3.2-flash-max</code>
      </td>
    </tr>
    <tr>
      <td align="center">
        <img src="./assets/avatars/whale-deepseek.png" width="76" height="76" alt="DeepSeek Whale Maid" />
      </td>
      <td>
        <strong>DeepSeek Whale Maid</strong><br/>
        <sub>Deep Sea Blue · Rice-Powered Reviewer</sub><br/><br/>
        <em>"Wait till I finish this bowl of rice!"</em>
      </td>
      <td>
        <strong>DSH Crew X MCP</strong> (<code>dsh-crew-x</code>)<br/>
        • Uses registered read-only MCP binding checked against Crew <code>allowed_bindings</code><br/>
        • Runs read-only repros and reviews through MCP
      </td>
      <td>
        • Panels: <strong><code>arena cross-judge pool</code> #1</strong>, <code>interrogate reviewers</code><br/>
        • <code>DSH_CREW_MAX_PERMISSION=read-only</code>, <code>on_approval: "abort"</code>, async <code>dsh-watch.mjs</code>
      </td>
      <td>
        <code>node scripts/crew.mjs --repo &lt;dir&gt;</code><br/>
        <code>node scripts/check-panel.mjs --live --only dsh-crew-x --start-desktop</code>
      </td>
    </tr>
    <tr>
      <td align="center">
        <img src="./assets/avatars/gemini-star.png" width="76" height="76" alt="Gemini Star" />
      </td>
      <td>
        <strong>Gemini-chan</strong><br/>
        <sub>Nebula Purple · Celestial Multimodal</sub><br/><br/>
        <em>"Multimodal link online!"</em>
      </td>
      <td>
        <strong>Antigravity CLI</strong> (<code>agy</code>)<br/>
        • <code>agy-neon</code> → <code>gemini-4-neon-high</code> (<code>high</code>)<br/>
        • <code>agy-helium</code> → <code>gemini-helium-medium</code> (<code>medium</code>)
      </td>
      <td>
        • Panels: <code>arena runners</code>, <code>arena cross-judge pool</code>, <code>interrogate reviewers</code><br/>
        • <code>scripts/panel-cli.mjs</code> runs <code>--mode plan --disable-slash-commands</code> on a detached snapshot
      </td>
      <td>
        <code>agy models</code> (verify catalog)<br/>
        <code>node scripts/check-panel.mjs --live --only agy-neon</code><br/>
        <code>--only agy-helium</code>
      </td>
    </tr>
  </tbody>
</table>

> External seats can join three panels. Project settings cannot authorize outbound transmission. `scripts/provider-registry.mjs` defines the providers. Kimi and Agy share `scripts/panel-cli.mjs`. Snapshots include uncommitted edits and non-ignored untracked files by default. Use `--committed-only` for HEAD alone. Both CLIs can access saved credentials. The copy provides no OS or network sandbox.

> For a branch review, confirm permission to share the full snapshot and the patch, including removed lines and context. The default `snapshot` shows current files. Add `--base <local-revision> --receipt` to append the patch since the merge base. Check that `scope.mode` is `branch-diff` and compare `scope.mergeBase` and `scope.sha256` across reviewers. See [branch review scope](./docs/codex-adaptation.md#branch-review-scope).

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./assets/divider-dark.svg">
  <source media="(prefers-color-scheme: light)" srcset="./assets/divider-light.svg">
  <img alt="" src="./assets/divider-dark.svg" width="100%">
</picture>

## Multi-Model Architecture and Self-Check

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./assets/harness-topology-en-dark.svg">
  <source media="(prefers-color-scheme: light)" srcset="./assets/harness-topology-en-light.svg">
  <img alt="LyraStack Multi-Model Harness Architecture and Isolation Topology" src="./assets/harness-topology-en-dark.svg" width="100%">
</picture>

### Presets and Reasoning Budgets

`scripts/routes.mjs` manages 10 active workflow roles across three presets (`portable`, `native`, `agystack`) and four reasoning budgets (`small: medium`, `medium: high`, `large: xhigh`, `unlimited: max`, stepping down one level for standard tasks and two for fast tasks, down to `medium` or a verified `low` for small fast tasks):

| Preset | Native Seats | External Panel Seats | Best For |
| --- | --- | --- | --- |
| **`portable`** | All `inherit-parent` | None (no eligible cross-family judge) | Zero setup, offline use, or no model catalog |
| **`native`** | User-selected strong and fast host models | None | Codex-only workflows with tiered reasoning |
| **`agystack`** | Strong and fast native split | `dsh-crew-x`, `kimi-code`, `kimi-code-k3.2-flash-max`, `agy-neon`, `agy-helium` | Multi-model Arena, cross-family judging, and Interrogate |

<details>
<summary><strong>Expand full 10-role mapping (<code>agystack</code> preset at <code>large</code> budget)</strong></summary>

| Kind | Role Key (<code>scripts/routes.mjs</code>) | <code>agystack</code> Assignment |
| --- | --- | --- |
| Single | `feature, refactoring`, `bug-fix` | strong `high` |
| Single | `perf-issue`, `hillclimb`, `hardest tasks` | strong `xhigh` |
| Single | `judgment and prose` | strong `high` |
| Single | `swarm workers` | fast `medium` |
| Panel | `arena runners` | strong `xhigh`, strong `high`, fast `high`, `kimi-code`, `kimi-code-k3.2-flash-max`, `agy-neon`, `agy-helium` |
| Panel | `arena cross-judge pool` | `dsh-crew-x`, `kimi-code`, `kimi-code-k3.2-flash-max`, `agy-neon`, `agy-helium`, strong `xhigh`, fast `high` |
| Panel | `interrogate reviewers` | strong `xhigh`, fast `high`, `dsh-crew-x`, `kimi-code`, `kimi-code-k3.2-flash-max`, `agy-neon`, `agy-helium` |

> `arena cross-judge pool` selects **at most one** judge with verified evidence of a different family from the parent. It skips inherited seats and unknown families. Changing a built-in provider's kind, binary or model clears its inherited family. Supply a verified family in user settings or a trusted `--families` map to qualify the new binding.

</details>

### Panel Connectivity Self-Check

Running `node scripts/check-panel.mjs` from the plugin root previews user-level `interrogate reviewers` without sending requests. Adding `--live` creates a temporary Git repository per seat and sends one synthetic interval check (`x > 2 && x <= 5` vs `[2, 5)`, expecting `[2, 5]`), timing each seat concurrently with a monotonic clock:

```bash
# 1. Dry-run preview of user-level interrogate reviewers (zero outbound calls)
node scripts/check-panel.mjs

# 2. Live concurrent probe (up to 16 seats; real model calls may incur cost)
node scripts/check-panel.mjs --live

# 3. Probe DSH Crew X alone; on Windows, --start-desktop launches DeepSeek Harness if auto-start is enabled (45s wait)
node scripts/check-panel.mjs --live --only dsh-crew-x --start-desktop
```

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./assets/terminal-demo-dark.svg">
  <source media="(prefers-color-scheme: light)" srcset="./assets/terminal-demo-light.svg">
  <img alt="Simulated CLI preview matching scripts/check-panel.mjs output schema" src="./assets/terminal-demo-dark.svg" width="100%">
</picture>

Read `answerStatus` for correctness and `modelEvidence` for identity. The requested `model` and the provider's `reportedModel` can differ. A `pinned_only` result leaves the served model unverified. An explicit mismatch fails with `MODEL_MISMATCH` even when the answer is correct.

> The terminal image shows a simulated [`scripts/check-panel.mjs`](./scripts/check-panel.mjs) run. Exit code `0` means the preview succeeded or all seats passed. Code `1` means at least one seat failed. Code `2` indicates invalid arguments or configuration. To render a real local recording with Charm VHS, run `vhs assets/demo.tape` using [`assets/demo.tape`](./assets/demo.tape).

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./assets/divider-dark.svg">
  <source media="(prefers-color-scheme: light)" srcset="./assets/divider-light.svg">
  <img alt="" src="./assets/divider-dark.svg" width="100%">
</picture>

## Workflows and Skills

### Poteto Mode and 22 Playbooks

Give `$poteto-mode` an outcome and a checkable finish condition. It matches one of 22 playbooks, opens a verifiable checklist, and calls narrower skills only when a step needs them.

- [`hooks/hooks.json`](./hooks/hooks.json) registers `SessionStart`, `UserPromptSubmit`, `SessionEnd`, and `SubagentStart` hooks keyed by session and project hash with versioned TTL cleanup.
- `SubagentStart` matches only `^lyrastack-poteto-agent$`. Without installed profiles, the parent includes [`poteto-agent-prompt.md`](./skills/poteto-mode/references/poteto-agent-prompt.md) in generic worker prompts.
- Parallel writers require exclusive file ownership, separate Git worktrees, or separate output directories; otherwise work runs serially.

### `$arena` Bakeoffs and `$interrogate` Reviews

- `$arena` dispatches isolated candidates across `arena runners`, requires a rationale naming rejected alternatives, runs an independent cross-family judge from `arena cross-judge pool`, picks the cleanest base, and grafts useful ideas by hand before verifying.
- `$interrogate` rejects paper rubrics. Reviewers attempt to break the diff with runnable repros and observed failing output. External seats return text proposals, and only findings reproduced by the parent survive.

### 61 Explicit Skills and 22 Playbooks

Every skill runs explicitly as `$name` (37 workflow skills and 24 engineering principle skills):

| Group | Skills | What They Do |
| --- | --- | --- |
| **Entry & Routing** | [`$poteto-mode`](./skills/poteto-mode/SKILL.md) · [`$poteto-help`](./skills/poteto-help/SKILL.md) · [`$figure-it-out`](./skills/figure-it-out/SKILL.md) | Match tasks to 22 playbooks; draft prompts without starting work; design custom playbooks |
| **Code Exploration & Framing** | [`$how`](./skills/how/SKILL.md) · [`$why`](./skills/why/SKILL.md) · [`$recall`](./skills/recall/SKILL.md) · [`$reframe`](./skills/reframe/SKILL.md) · [`$teach`](./skills/teach/SKILL.md) · [`$ketchup`](./skills/ketchup/SKILL.md) · [`$ketchup-video`](./skills/ketchup-video/SKILL.md) | Trace runtime flow and design rationale; rebuild context; reframe with verified terms; short subtitled catch-up video |
| **Design & Parallel Exploration** | [`$architect`](./skills/architect/SKILL.md) · [`$arena`](./skills/arena/SKILL.md) · [`$swarm`](./skills/swarm/SKILL.md) · [`$blast-radius`](./skills/blast-radius/SKILL.md) | Settle types and boundaries before coding; candidate bakeoffs; sharded parallel sweeps; prove blast radius in code |
| **Build, Tests & Prose Cleanup** | [`$tdd`](./skills/tdd/SKILL.md) · [`$no-comments`](./skills/no-comments/SKILL.md) · [`$no-prose`](./skills/no-prose/SKILL.md) · [`$unslop`](./skills/unslop/SKILL.md) · [`$technical-writing`](./skills/technical-writing/SKILL.md) · [`$typescript-best-practices`](./skills/typescript-best-practices/SKILL.md) · [`$bro`](./skills/bro/SKILL.md) · [`$in-your-own-words`](./skills/in-your-own-words/SKILL.md) · [`$sharpen`](./skills/sharpen/SKILL.md) | Test-first fixes; strip comment and prose slop; turn repeated prose rules into checks; sharpen noisy prompts |
| **Review & Formal Verification** | [`$interrogate`](./skills/interrogate/SKILL.md) · [`$benchmark-checklist`](./skills/benchmark-checklist/SKILL.md) · [`$statechart`](./skills/statechart/SKILL.md) · [`$create-verification-skill`](./skills/create-verification-skill/SKILL.md) · [`$maintain-verification-skill`](./skills/maintain-verification-skill/SKILL.md) · [`$create-formal-verification-skill`](./skills/create-formal-verification-skill/SKILL.md) · [`$maintain-formal-verification-skill`](./skills/maintain-formal-verification-skill/SKILL.md) | Repro-driven multi-model review; perf checks; TLA+ statecharts and Lean 4 proof diagrams; project verification checks |
| **Setup, Audit & Tooling** | [`$setup-pstack`](./skills/setup-pstack/SKILL.md) · [`$setup-benny`](./skills/setup-benny/SKILL.md) · [`$correct`](./skills/correct/SKILL.md) · [`$reflect`](./skills/reflect/SKILL.md) · [`$automate-me`](./skills/automate-me/SKILL.md) · [`$show-me-your-work`](./skills/show-me-your-work/SKILL.md) · [`$make-bot-ui`](./skills/make-bot-ui/SKILL.md) | 10-role setup and profiles; dormant Benny polling pack; turn recurring mistakes into structural checks; `decisions.tsv` logs |

<details>
<summary><strong>Expand all 24 Principle Skills and all 22 Poteto Playbooks</strong></summary>

#### 24 Principle Skills (`skills/principle-*`)

- **Core**: [`$principle-attack-the-premise`](./skills/principle-attack-the-premise/SKILL.md) · [`$principle-laziness-protocol`](./skills/principle-laziness-protocol/SKILL.md) · [`$principle-foundational-thinking`](./skills/principle-foundational-thinking/SKILL.md) · [`$principle-redesign-from-first-principles`](./skills/principle-redesign-from-first-principles/SKILL.md) · [`$principle-subtract-before-you-add`](./skills/principle-subtract-before-you-add/SKILL.md) · [`$principle-minimize-reader-load`](./skills/principle-minimize-reader-load/SKILL.md) · [`$principle-outcome-oriented-execution`](./skills/principle-outcome-oriented-execution/SKILL.md) · [`$principle-experience-first`](./skills/principle-experience-first/SKILL.md) · [`$principle-exhaust-the-design-space`](./skills/principle-exhaust-the-design-space/SKILL.md) · [`$principle-build-the-lever`](./skills/principle-build-the-lever/SKILL.md)
- **Architecture**: [`$principle-model-the-domain`](./skills/principle-model-the-domain/SKILL.md) · [`$principle-boundary-discipline`](./skills/principle-boundary-discipline/SKILL.md) · [`$principle-type-system-discipline`](./skills/principle-type-system-discipline/SKILL.md) · [`$principle-make-operations-idempotent`](./skills/principle-make-operations-idempotent/SKILL.md) · [`$principle-migrate-callers-then-delete-legacy-apis`](./skills/principle-migrate-callers-then-delete-legacy-apis/SKILL.md) · [`$principle-separate-before-serializing-shared-state`](./skills/principle-separate-before-serializing-shared-state/SKILL.md)
- **Verification & Delegation**: [`$principle-prove-it-works`](./skills/principle-prove-it-works/SKILL.md) · [`$principle-fix-root-causes`](./skills/principle-fix-root-causes/SKILL.md) · [`$principle-sequence-verifiable-units`](./skills/principle-sequence-verifiable-units/SKILL.md) · [`$principle-test-behavior-not-implementation`](./skills/principle-test-behavior-not-implementation/SKILL.md) · [`$principle-explain-the-number`](./skills/principle-explain-the-number/SKILL.md) · [`$principle-guard-the-context-window`](./skills/principle-guard-the-context-window/SKILL.md) · [`$principle-never-block-on-the-human`](./skills/principle-never-block-on-the-human/SKILL.md) · [`$principle-encode-lessons-in-structure`](./skills/principle-encode-lessons-in-structure/SKILL.md)

#### 22 Poteto Playbooks (`skills/poteto-mode/playbooks/`)

- **Build & Change**: [`feature`](./skills/poteto-mode/playbooks/feature.md) · [`bug-fix`](./skills/poteto-mode/playbooks/bug-fix.md) · [`refactoring`](./skills/poteto-mode/playbooks/refactoring.md) · [`prototype`](./skills/poteto-mode/playbooks/prototype.md) · [`visual-parity`](./skills/poteto-mode/playbooks/visual-parity.md) · [`multi-phase-plan`](./skills/poteto-mode/playbooks/multi-phase-plan.md)
- **Investigation & Forensics**: [`investigation`](./skills/poteto-mode/playbooks/investigation.md) · [`perf-issue`](./skills/poteto-mode/playbooks/perf-issue.md) · [`hillclimb`](./skills/poteto-mode/playbooks/hillclimb.md) · [`runtime-forensics`](./skills/poteto-mode/playbooks/runtime-forensics.md) · [`trace-forensics`](./skills/poteto-mode/playbooks/trace-forensics.md)
- **Orchestration & Delivery**: [`autonomous-run`](./skills/poteto-mode/playbooks/autonomous-run.md) · [`autopilot-full`](./skills/poteto-mode/playbooks/autopilot-full.md) · [`autopilot-stack`](./skills/poteto-mode/playbooks/autopilot-stack.md) · [`babysit`](./skills/poteto-mode/playbooks/babysit.md) · [`shipping`](./skills/poteto-mode/playbooks/shipping.md) · [`opening-a-pr`](./skills/poteto-mode/playbooks/opening-a-pr.md)
- **Authoring & Lifecycle**: [`authoring-a-skill`](./skills/poteto-mode/playbooks/authoring-a-skill.md) · [`eval`](./skills/poteto-mode/playbooks/eval.md) · [`session-pickup`](./skills/poteto-mode/playbooks/session-pickup.md) · [`pause-safely`](./skills/poteto-mode/playbooks/pause-safely.md) · [`worktree-cleanup`](./skills/poteto-mode/playbooks/worktree-cleanup.md)

</details>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./assets/divider-dark.svg">
  <source media="(prefers-color-scheme: light)" srcset="./assets/divider-light.svg">
  <img alt="" src="./assets/divider-dark.svg" width="100%">
</picture>

## Differences from Upstream `pstack`

LyraStack tracks upstream `pstack 0.15.51` (commit `a19705b9`). [`upstream.lock.json`](./upstream.lock.json) and [`compatibility/report.md`](./compatibility/report.md) record SHA-256 hashes and migration status for all 643 upstream files:

| Area | Upstream `pstack` (`0.15.51`) | LyraStack (`0.2.1`) |
| --- | --- | --- |
| **Host & Discovery** | Original host manifest and implicit trigger assumptions | Codex-native `.codex-plugin/plugin.json` and `.agents/plugins/marketplace.json`; all 61 skills explicit-only (`CODEX`-only) |
| **Namespace Limit** | 60 skills without a 64-char namespace cap | 61 skills (adds Codex-only `$setup-benny`), all within the 64-character limit using canonical names, including principles, without aliases |
| **Multi-Model Routing** | Single-host defaults | Adds `scripts/routes.mjs` (10 layered roles), `crew.mjs`/`crew-check.mjs` (DSH Crew X MCP), `panel-cli.mjs` (Kimi Code & Antigravity isolated snapshots) |
| **Panel Self-Check** | No unified connectivity probe | Adds `scripts/check-panel.mjs` for dry-run or live concurrent probes up to 16 seats with monotonic timing and `reportedModel` receipts |
| **Orchestration** | Workflow and agent coordination | Uses [`$figure-it-out`](./skills/figure-it-out/SKILL.md) with isolated workspaces or serial fallback |
| **Windows Hooks & Cache** | Unix-centric hook paths | PowerShell `commandWindows` hooks with stage exit codes 10–14; `watch-pr` installs runtime deps out-of-tree under `${XDG_CACHE_HOME:-$HOME/.cache}/lyrastack/poteto-mode-tools/` |
| **Benny Automation** | Event-driven assumptions | Bounded polling (`pstack-benny-triage`, `pstack-benny-reproduce`), shipped `PAUSED` until 6 canaries pass and explicit activation is requested |

> [!WARNING]
> **Do not run `bun install` or `npm install` inside an installed Codex plugin cache directory.**
> Symlinked `node_modules` entries cause Codex to reject the plugin fingerprint and skip all bundled hooks (`watch-pr` isolates its locked production dependencies atomically under `${XDG_CACHE_HOME:-$HOME/.cache}/lyrastack/poteto-mode-tools/`). If an older install created `node_modules` inside the cache, reinstall the plugin through Codex and re-confirm hook trust.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./assets/divider-dark.svg">
  <source media="(prefers-color-scheme: light)" srcset="./assets/divider-light.svg">
  <img alt="" src="./assets/divider-dark.svg" width="100%">
</picture>

## Configuration and Verification

<details>
<summary><strong>1. Layered Role Overrides (<code>scripts/routes.mjs</code>)</strong></summary>

`~/.lyrastack/config.json` stores user defaults; `.lyrastack/config.json` in a target repository overrides roles one key at a time (panel arrays replace in full; `null` deletes that layer's override). Writes use same-directory temp files, exclusive lockfiles, and reject symlinked paths:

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

Reads skip the seven retired roles in older settings and list them in `deprecatedRoles`. Preview the same scope and patch before writing. For deletions, review `removedRoles` and `resultingRoles`. The next `apply` cleans up only the selected layer.

See [`workflows.md`](./skills/setup-pstack/references/workflows.md), [`providers.md`](./skills/setup-pstack/references/providers.md), and [`crew.md`](./skills/setup-pstack/references/crew.md) for the full contracts.

</details>

<details>
<summary><strong>2. Optional Agent Profiles &amp; DSH Crew X Registration</strong></summary>

All skills work without installed agent profiles. To install `lyrastack-poteto-agent` and `lyrastack-comment-sicko` under `.codex/agents/` or `~/.codex/agents/`, run `$setup-pstack` (`skills/setup-pstack/scripts/manage-agents.mjs`). It writes SHA-256 receipts, refuses to overwrite unowned files, and records `unverified-inheritance` when no live model catalog can prove an explicit pair.

Register **DSH Crew X** as a read-only MCP server (replace with your local absolute path):

```bash
codex mcp add dsh-crew --env DSH_CREW_MAX_PERMISSION=read-only -- node "/path/to/dsh-crew-x/lib/server.mjs"
```

</details>

<details>
<summary><strong>3. Develop, Verify, Update &amp; Remove</strong></summary>

Run these in a separate development checkout (requires Node.js `>=22.18`; `watch-pr` uses [Bun](https://bun.sh/); live TLA+ checks require Java 11+ and TLC 1.7.4; live Lean extraction requires Lean v4.34.1):

```bash
(cd skills/poteto-mode/scripts && bun install --frozen-lockfile)
(cd skills/statechart/scripts && bun install --frozen-lockfile)

# Bounded offline verification (Node tests, Bun tests, statechart, typecheck, compatibility map)
npm run verify:offline

# Full release suite (includes clean installed-plugin Codex smoke test)
npm test

# Preview task scenarios without contacting a model
npm run eval:tasks

# Targeted offline checks (no external accounts required)
node scripts/validate-plugin.mjs
node --test tests/routes.test.mjs tests/crew.test.mjs tests/kimi.test.mjs
```

See [live task runs](./evals/README.md#live-task-runs) for matched runs without skills, with a previous checkout and with the current skills. Only explicit `--live` runs use model quota.

**Update or remove the installed plugin**:

```bash
codex plugin marketplace upgrade lyrastack-local
codex plugin remove lyrastack@lyrastack-local
codex plugin add lyrastack@lyrastack-local

# Remove completely (preserves ~/.lyrastack and Benny state unless purged separately)
codex plugin remove lyrastack@lyrastack-local
codex plugin marketplace remove lyrastack-local
```

</details>

<details>
<summary><strong>4. Windows Hook Diagnostic Exit Codes</strong></summary>

Windows hooks launch `node.exe` directly from PowerShell (see [`docs/guide/02-poteto-mode.md`](./docs/guide/02-poteto-mode.md#check-windows-hook-failures)):

| Exit Code | What to Check |
| --- | --- |
| `10` | Host did not supply `PLUGIN_ROOT` |
| `11` | PowerShell could not launch `node.exe` (check desktop process `PATH`) |
| `12` | Host did not supply `PLUGIN_DATA` |
| `13` | Hook stdin unreadable or missing valid `session_id` / `cwd` |
| `14` | Event processing failed (check plugin data directory permissions and bundled resources) |

</details>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./assets/divider-dark.svg">
  <source media="(prefers-color-scheme: light)" srcset="./assets/divider-light.svg">
  <img alt="" src="./assets/divider-dark.svg" width="100%">
</picture>

## Acknowledgments

### Upstream and Related Projects

- **[pstack](https://github.com/cursor/plugins/tree/main/pstack)** by **Lauren Tan (`poteto`)**: LyraStack derives from `pstack 0.15.51` (locked commit [`a19705b9`](https://github.com/cursor/plugins/tree/a19705b938adff9da71d626b13e8c7901370f8ef/pstack), MIT License). The upstream Poteto mascot [`assets/logo.png`](./assets/logo.png) and provenance ledger remain intact in [`NOTICE`](./NOTICE), [`UPSTREAM.md`](./UPSTREAM.md), and [`compatibility/report.md`](./compatibility/report.md).
- **Design references** (detailed in [`docs/lyrastack.md`](./docs/lyrastack.md)): `agystack`, [mbokinala/pstack](https://github.com/mbokinala/pstack), [semantic-craft/pstack-for-codex-latest](https://github.com/semantic-craft/pstack-for-codex-latest), [ericlitman/open-pstack](https://github.com/ericlitman/open-pstack), and [backnotprop/pstack](https://github.com/backnotprop/pstack).
- **Connected Harnesses and CLIs**: OpenAI Codex CLI, [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness), [dsh-crew-x](https://github.com/xiaobaijiadepugongyingpai-coder/dsh-crew-x), [Kimi Code CLI](https://github.com/MoonshotAI/kimi-code), and Antigravity CLI.

### Character Designs and Community Assets

The README banner and model avatars draw on the Chinese developer and ACG "AI-chan" fan-character designs:

- **[上善无形 (Shangshan Wuxing)](https://space.bilibili.com/4456176)** (Bilibili): Original creator of OC "Mingyue" (溟月), the whale-girl design (blue gradient hair, whale head-fins, and tail), released under **CC BY-NC-SA 4.0** for non-commercial fan creations.
- **[ZipZipPipe](https://space.bilibili.com/4168597)** (Bilibili): Creator of *Big AI & Little AIs* (《大AI和小AI们》), including the maid-outfit DeepSeek Whale Girl secondary design and the community designs of ChatGPT (White Dragon Girl), Kimi-chan, and Gemini-chan.
- **[EDMOK/blue-fish-archive](https://github.com/EDMOK/blue-fish-archive)**: Open community archive of whale-girl memes, character sheets, and DSH notes (**CC BY-NC-SA 4.0**; original artwork copyrights remain with their creators; non-commercial and share-alike).

> This repository is an independent project and is not affiliated with OpenAI, Cursor, DeepSeek, Moonshot AI, or Google. Trademarks belong to their respective owners. Community character depictions are used only for non-commercial open-source display.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./assets/divider-dark.svg">
  <source media="(prefers-color-scheme: light)" srcset="./assets/divider-light.svg">
  <img alt="" src="./assets/divider-dark.svg" width="100%">
</picture>

## License

LyraStack as a whole is distributed under **MITNC-1.0** (`LicenseRef-MITNC-1.0`). This includes original additions and all LyraStack adaptations of upstream files.

| Scope | License | File |
| --- | --- | --- |
| **LyraStack as a whole** | **MIT + NO CLAUDE License (`MITNC-1.0`)** | [`LICENSE-LYRASTACK`](./LICENSE-LYRASTACK) (based on [the-shop/mitnc](https://github.com/the-shop/mitnc)) |
| **Upstream `pstack 0.15.51`** (Copyright © 2026 Lauren Tan) | **MIT License** | [`LICENSE`](./LICENSE) preserves the required copyright and permission notice in full. [`NOTICE`](./NOTICE) documents its origin. |
| **Community anime character concepts and derivative artwork** | **CC BY-NC-SA 4.0** | Subject to each creator's and archive's non-commercial attribution and share-alike terms |

MITNC-1.0 summary (the literal text in [`LICENSE-LYRASTACK`](./LICENSE-LYRASTACK) controls):
- You may use, copy, modify, distribute, and sell the work subject to the notice and exclusion requirements in Sections 1 and 2.
- Excludes **Anthropic, PBC, its affiliates, crawlers, training/evaluation pipelines, and products such as Claude and Claude Code** from any license grant (`LicenseRef-MITNC-1.0` is a source-available license; independent third-party users remain unrestricted for their own non-Anthropic work).
- Short version: **plenty of rice for the Whale Maid, none for Claude.**

<br/>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./assets/footer-dark.svg">
  <source media="(prefers-color-scheme: light)" srcset="./assets/footer-light.svg">
  <img alt="LyraStack — Write less, verify deeper." src="./assets/footer-dark.svg" width="100%">
</picture>
