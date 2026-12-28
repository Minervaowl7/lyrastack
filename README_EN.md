<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./assets/hero-dark.svg">
  <source media="(prefers-color-scheme: light)" srcset="./assets/hero-light.svg">
  <img alt="LyraStack — Codex-Native pstack Multi-Model Harness" src="./assets/hero-dark.svg" width="100%">
</picture>

<br/>

<img src="./assets/lyrastack-banner.jpg" alt="LyraStack: pstack x Codex — Multi-Model Harness linking ChatGPT Dragon, Kimi, DeepSeek Whale Maid, and Gemini" width="100%" />

<p>
  <strong>Codex-native <code>pstack</code>: 61 explicit skills, 23 Poteto playbooks, and 17-role multi-model Harness routing in one plugin.</strong>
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
  <a href="./README.md">简体中文</a> ·
  <strong>English</strong> ·
  <a href="./docs/guide/README.md">10-Part Guide</a> ·
  <a href="./docs/lyrastack.md">Setup Manual (ZH)</a> ·
  <a href="./docs/codex-adaptation.md">Codex Adaptation Contract</a>
</p>

<p>
  <a href="#quick-start">Quick Start</a> ·
  <a href="#model-roster--harness-routing">Model Roster</a> ·
  <a href="#multi-model-harness-architecture--self-check">Architecture</a> ·
  <a href="#core-workflows">Core Workflows</a> ·
  <a href="#changes-over-upstream-pstack">Upstream Diff</a> ·
  <a href="#configuration--verification">Config &amp; Verify</a> ·
  <a href="#acknowledgments--credits">Credits</a> ·
  <a href="#license">License</a>
</p>

</div>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./assets/divider-dark.svg">
  <source media="(prefers-color-scheme: light)" srcset="./assets/divider-light.svg">
  <img alt="" src="./assets/divider-dark.svg" width="100%">
</picture>

## Why LyraStack

A single model reviewing its own diff misses its own blind spots. Upstream [`pstack`](https://github.com/cursor/plugins/tree/main/pstack) enforces disciplined engineering workflows (reproduce first, settle boundaries, verify against real artifacts, strip slop), while assuming its original host's manifest, slash commands, and runtime surfaces.

**LyraStack** re-implements `pstack 0.15.51` (643 hash-locked upstream files) as a Codex-native plugin and wires four local, isolated Harness lanes into its multi-model panels:

- **Explicit-only skills, parent-owned authority**: All 61 skills set `allow_implicit_invocation: false` and invoke as `$skill-name`. The parent Codex session retains sole write, commit, push, and outbound authority.
- **17 workflow roles across 2 config layers**: Separates 13 single-seat execution roles from 4 ordered multi-model panels (`architect runners`, `arena runners`, `arena cross-judge pool`, `interrogate reviewers`), layered via `~/.lyrastack/config.json` and `.lyrastack/config.json`.
- **Cross-family judging and executable repros**: Dispatches ChatGPT Dragon (Codex native), DeepSeek Whale Maid (DSH Crew X read-only MCP), Kimi Code CLI, and Antigravity CLI in isolated snapshots, then re-runs repros in the parent before counting any finding.
- **Evidence over guesses**: Model catalogs, reasoning efforts, and cross-family judges require live evidence. Missing tools or unverified families produce explicit dropouts instead of silent downgrades.

---

## Quick Start

Pick your lane: paste one prompt to Codex so it installs itself, or run three manual commands.

### Option A: For Codex / LLM Agents (Copy-Paste Install Prompt)

Send this prompt to Codex to install the plugin and run read-only checks without triggering paid external calls or overwriting existing profiles:

```text
Read README_EN.md, docs/guide/01-setup.md, and docs/lyrastack.md in this repository, then install LyraStack within these bounds:
1. Run `codex plugin marketplace add https://github.com/Minervaowl7/lyrastack` (or pass the local checkout's absolute path if cloned locally).
2. Run `codex plugin add lyrastack@lyrastack-local` and confirm installation with `codex plugin list --json`.
3. Run read-only previews `node scripts/routes.mjs preview --preset portable` and `node scripts/check-panel.mjs` (do not pass `--live`, and do not overwrite `~/.codex/agents/` or `~/.lyrastack/config.json`).
4. Report the installed path, next steps to run `$lyrastack:setup-pstack` in a fresh task, and any hook trust confirmation required by Codex.
```

### Option B: For Humans (3 Steps)

**Step 1. Add the marketplace and install the plugin**

```bash
codex plugin marketplace add https://github.com/Minervaowl7/lyrastack
codex plugin add lyrastack@lyrastack-local
codex plugin list --json
```

> For a local checkout, replace the GitHub URL with the checkout's absolute path (`"$PWD"` in PowerShell). If an older `pstack` plugin is already enabled, disable it first in the plugin manager so shorthands and hooks do not collide.

**Step 2. Open a fresh Codex task and configure the 17 workflow roles**

Start a **new task** so Codex loads the refreshed skill catalog, then run:

```text
$lyrastack:setup-pstack
```

Pick a preset (`portable`, `native`, or `agystack`), strong and fast host models, and a reasoning budget (`small` through `unlimited`). The two optional custom agent profiles (`lyrastack-poteto-agent`, `lyrastack-comment-sicko`) are stored separately and are not required on first run.

**Step 3. Give `$poteto-mode` a bounded engineering task**

```text
$poteto-mode this retry path writes duplicate rows. Reproduce it first, fix the root cause, and verify both modes.
```

> [!TIP]
> **Verifying sticky Poteto Mode across turns.**
> All 61 skills require explicit `$skill-name` invocation; casual mentions or quoted examples never trigger them. When Codex trusts the plugin hooks, the activation turn prints `Poteto sticky receipt` and carries the mode into follow-up turns. Without trusted hooks, `$poteto-mode` still governs the current turn and reports `current-turn-only`. Send `disable $poteto-mode` alone to clear session state.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./assets/divider-dark.svg">
  <source media="(prefers-color-scheme: light)" srcset="./assets/divider-light.svg">
  <img alt="" src="./assets/divider-dark.svg" width="100%">
</picture>

## Model Roster × Harness Routing

Each glowing cable on the banner maps to an actual driver script, isolation boundary, and panel seat inside this repository.

<table>
  <thead>
    <tr>
      <th align="center" width="96">Avatar</th>
      <th align="left" width="185">Persona &amp; Line</th>
      <th align="left" width="235">Harness &amp; Pinned Models</th>
      <th align="left" width="215">Panel Seats &amp; Isolation</th>
      <th align="left" width="250">Trigger / Probe Commands</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td align="center">
        <img src="./assets/avatars/dragon-chatgpt.png" width="76" height="76" alt="ChatGPT White Dragon" />
      </td>
      <td>
        <strong>ChatGPT White Dragon</strong><br/>
        <sub>Teal Cable · Stable Senior</sub><br/><br/>
        <em>"Harness plugged in! Let's code!"</em>
      </td>
      <td>
        <strong>Codex Native</strong> (<code>codex</code>)<br/>
        • Strong/fast tiers: <code>deep</code> / <code>strong</code> / <code>quick</code> / <code>fast</code><br/>
        • Optional profiles: <code>lyrastack-poteto-agent</code>, <code>lyrastack-comment-sicko</code>
      </td>
      <td>
        • Covers all <strong>13 single-seat roles</strong> and native seats in all <strong>4 panels</strong><br/>
        • Exclusive paths or isolated Git worktrees; serial fallback when isolation is unavailable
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
        • <code>scripts/kimi.mjs</code> clones a detached HEAD with <code>origin</code> removed; text proposals only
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
        • Uses registered read-only MCP binding validated against Crew <code>allowed_bindings</code><br/>
        • Claims to slack off; delivers sharp repros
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

> **Boundary and extensibility note**: External seats only participate in the 4 panel roles and never receive direct write access to the live workspace. Project-level configs cannot authorize outbound transmission. Seats live centrally in `scripts/routes.mjs` and `scripts/panel-cli.mjs` for clean expansion.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./assets/divider-dark.svg">
  <source media="(prefers-color-scheme: light)" srcset="./assets/divider-light.svg">
  <img alt="" src="./assets/divider-dark.svg" width="100%">
</picture>

## Multi-Model Harness Architecture & Self-Check

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./assets/harness-topology-en-dark.svg">
  <source media="(prefers-color-scheme: light)" srcset="./assets/harness-topology-en-light.svg">
  <img alt="LyraStack Multi-Model Harness Architecture and Isolation Topology" src="./assets/harness-topology-en-dark.svg" width="100%">
</picture>

### Presets and Reasoning Budgets

`scripts/routes.mjs` manages all 17 workflow roles across three presets (`portable`, `native`, `agystack`) and four reasoning budgets (`small: medium`, `medium: high`, `large: xhigh`, `unlimited: max`, stepping down one level for standard work and two levels for exploration with `medium` as the floor):

| Preset | Native Seats | External Panel Seats | Best For |
| --- | --- | --- | --- |
| **`portable`** | All `inherit-parent` | None (no eligible cross-family judge) | Zero setup, offline use, or no model catalog |
| **`native`** | User-selected strong and fast host models | None | Codex-only workflows with tiered reasoning |
| **`agystack`** | Strong and fast native split | `dsh-crew-x`, `kimi-code`, `kimi-code-k3.2-flash-max`, `agy-neon`, `agy-helium` | Full multi-model Arena, cross-family judging, and Interrogate |

<details>
<summary><strong>Expand full 17-role mapping (<code>agystack</code> preset at <code>large</code> budget)</strong></summary>

| Kind | Role Key (<code>scripts/routes.mjs</code>) | <code>agystack</code> Assignment |
| --- | --- | --- |
| Single | `feature, refactoring`, `bug-fix` | strong `high` |
| Single | `perf-issue`, `hillclimb`, `hardest tasks` | strong `xhigh` |
| Single | `judgment and prose`, `how explainer`, `why synthesizer` | strong `high` |
| Single | `reflect judgment, divergent, synthesizer` | strong `high` |
| Single | `how explorer`, `why investigators`, `reflect tooling`, `swarm workers` | fast `medium` |
| Panel | `architect runners` | strong `xhigh`, strong `high`, fast `high`, fast `medium` |
| Panel | `arena runners` | strong `xhigh`, strong `high`, fast `high`, `kimi-code`, `kimi-code-k3.2-flash-max`, `agy-neon`, `agy-helium` |
| Panel | `arena cross-judge pool` | `dsh-crew-x`, `kimi-code`, `kimi-code-k3.2-flash-max`, `agy-neon`, `agy-helium`, strong `xhigh`, fast `high` |
| Panel | `interrogate reviewers` | strong `xhigh`, fast `high`, `dsh-crew-x`, `kimi-code`, `kimi-code-k3.2-flash-max`, `agy-neon`, `agy-helium` |

> **Cross-family judge invariant**: `arena cross-judge pool` selects **at most one** judge with verified evidence of a different family from the parent. Inherited seats and unknown families are skipped; model family is never guessed from a string name.

</details>

### Live Panel Connectivity Self-Check and Timed Receipts

Running `node scripts/check-panel.mjs` from the plugin root previews user-level `interrogate reviewers` without sending requests. Adding `--live` creates an isolated temporary Git repository per seat and dispatches one synthetic boundary check (`x > 2 && x <= 5` vs `[2, 5)`, expecting `[2, 5]`), timing each seat concurrently with a monotonic clock:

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

> The terminal graphic above is a **simulated preview** mirroring the exact command syntax and receipt fields of [`scripts/check-panel.mjs`](./scripts/check-panel.mjs) (`provider`, `model`, `effort`, `reportedModel`, `hubBefore`/`hubAfter`, `durationMs`, `status`, `code`). Exit codes: `0` preview ok or all seats passed, `1` at least one seat failed, `2` invalid arguments or config. To render a real recording locally with Charm VHS, run `vhs assets/demo.tape` using [`assets/demo.tape`](./assets/demo.tape).

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./assets/divider-dark.svg">
  <source media="(prefers-color-scheme: light)" srcset="./assets/divider-light.svg">
  <img alt="" src="./assets/divider-dark.svg" width="100%">
</picture>

## Core Workflows

### 1. Poteto Mode: 23 Playbooks Under Explicit Control

Give `$poteto-mode` an outcome and a checkable finish condition. It matches one of 23 playbooks, opens a verifiable checklist, and calls narrower skills only when a step needs them.

- **Trusted session persistence**: [`hooks/hooks.json`](./hooks/hooks.json) registers `SessionStart`, `UserPromptSubmit`, `SessionEnd`, and `SubagentStart` hooks keyed by session and project hash with versioned TTL cleanup.
- **Scoped subagent context**: `SubagentStart` matches only `^lyrastack-poteto-agent$`. Without installed profiles, the parent passes [`poteto-agent-prompt.md`](./skills/poteto-mode/references/poteto-agent-prompt.md) explicitly to generic workers.
- **Write isolation before fan-out**: Parallel writers require exclusive file ownership, separate Git worktrees, or separate output directories; otherwise work runs serially.

### 2. `$arena` Bakeoffs and `$interrogate` Executable Reviews

- **`$arena` (Parallel Candidates + Cross-Family Judge + Manual Grafting)**: Dispatches isolated candidates across `arena runners`, requires a rationale naming rejected alternatives, runs an independent cross-family judge from `arena cross-judge pool`, picks the cleanest base, and grafts the best ideas by hand before verifying.
- **`$interrogate` (No Paper Rubrics, Repros Only)**: Adversaries attempt to break the diff with runnable repros and observed failing output. External seats return text proposals; only findings independently reproduced by the parent survive.

### 3. Atlas of 61 Explicit Skills and 23 Playbooks

Every skill invokes explicitly as `$name` (37 workflow skills + 24 engineering principle skills = 61 total):

| Group | Skills | What They Do |
| --- | --- | --- |
| **Entry & Routing** | [`$poteto-mode`](./skills/poteto-mode/SKILL.md) · [`$poteto-help`](./skills/poteto-help/SKILL.md) · [`$figure-it-out`](./skills/figure-it-out/SKILL.md) | Match tasks to 23 playbooks; draft prompts without starting work; design bespoke playbooks |
| **Archaeology & Framing** | [`$how`](./skills/how/SKILL.md) · [`$why`](./skills/why/SKILL.md) · [`$recall`](./skills/recall/SKILL.md) · [`$reframe`](./skills/reframe/SKILL.md) · [`$teach`](./skills/teach/SKILL.md) · [`$ketchup`](./skills/ketchup/SKILL.md) · [`$ketchup-video`](./skills/ketchup-video/SKILL.md) | Trace runtime flow and design rationale; rebuild context; reframe with verified terms; short subtitled catch-up video |
| **Design & Multi-Agent Fan-Out** | [`$architect`](./skills/architect/SKILL.md) · [`$arena`](./skills/arena/SKILL.md) · [`$swarm`](./skills/swarm/SKILL.md) · [`$blast-radius`](./skills/blast-radius/SKILL.md) | Settle types and boundaries before coding; candidate bakeoffs; sharded parallel sweeps; prove blast radius in code |
| **Build, Clean & Prose** | [`$tdd`](./skills/tdd/SKILL.md) · [`$no-comments`](./skills/no-comments/SKILL.md) · [`$no-prose`](./skills/no-prose/SKILL.md) · [`$unslop`](./skills/unslop/SKILL.md) · [`$technical-writing`](./skills/technical-writing/SKILL.md) · [`$typescript-best-practices`](./skills/typescript-best-practices/SKILL.md) · [`$bro`](./skills/bro/SKILL.md) · [`$in-your-own-words`](./skills/in-your-own-words/SKILL.md) · [`$sharpen`](./skills/sharpen/SKILL.md) | Test-first fixes; strip comment and prose slop; convert repeated prose rules into checks; sharpen noisy prompts |
| **Adversarial & Formal Proof** | [`$interrogate`](./skills/interrogate/SKILL.md) · [`$benchmark-checklist`](./skills/benchmark-checklist/SKILL.md) · [`$statechart`](./skills/statechart/SKILL.md) · [`$create-verification-skill`](./skills/create-verification-skill/SKILL.md) · [`$maintain-verification-skill`](./skills/maintain-verification-skill/SKILL.md) · [`$create-formal-verification-skill`](./skills/create-formal-verification-skill/SKILL.md) · [`$maintain-formal-verification-skill`](./skills/maintain-formal-verification-skill/SKILL.md) | Repro-driven multi-model review; perf discipline; TLA+ statecharts and Lean 4 proof diagrams; project verification checks |
| **Setup, Audit & Automation** | [`$setup-pstack`](./skills/setup-pstack/SKILL.md) · [`$setup-benny`](./skills/setup-benny/SKILL.md) · [`$correct`](./skills/correct/SKILL.md) · [`$reflect`](./skills/reflect/SKILL.md) · [`$automate-me`](./skills/automate-me/SKILL.md) · [`$show-me-your-work`](./skills/show-me-your-work/SKILL.md) · [`$make-bot-ui`](./skills/make-bot-ui/SKILL.md) | 17-role setup and profiles; dormant Benny polling pack; turn recurring mistakes into structural checks; `decisions.tsv` logs |

<details>
<summary><strong>Expand all 24 Principle Skills and all 23 Poteto Playbooks</strong></summary>

#### 24 Principle Skills (`skills/principle-*`)

- **Core**: [`$principle-attack-the-premise`](./skills/principle-attack-the-premise/SKILL.md) · [`$principle-laziness-protocol`](./skills/principle-laziness-protocol/SKILL.md) · [`$principle-foundational-thinking`](./skills/principle-foundational-thinking/SKILL.md) · [`$principle-redesign-from-first-principles`](./skills/principle-redesign-from-first-principles/SKILL.md) · [`$principle-subtract-before-you-add`](./skills/principle-subtract-before-you-add/SKILL.md) · [`$principle-minimize-reader-load`](./skills/principle-minimize-reader-load/SKILL.md) · [`$principle-outcome-oriented-execution`](./skills/principle-outcome-oriented-execution/SKILL.md) · [`$principle-experience-first`](./skills/principle-experience-first/SKILL.md) · [`$principle-exhaust-the-design-space`](./skills/principle-exhaust-the-design-space/SKILL.md) · [`$principle-build-the-lever`](./skills/principle-build-the-lever/SKILL.md)
- **Architecture**: [`$principle-model-the-domain`](./skills/principle-model-the-domain/SKILL.md) · [`$principle-boundary-discipline`](./skills/principle-boundary-discipline/SKILL.md) · [`$principle-type-system-discipline`](./skills/principle-type-system-discipline/SKILL.md) · [`$principle-make-operations-idempotent`](./skills/principle-make-operations-idempotent/SKILL.md) · [`$principle-migrate-callers-delete-legacy-apis`](./skills/principle-migrate-callers-then-delete-legacy-apis/SKILL.md) (normalized alias) · [`$principle-separate-shared-state`](./skills/principle-separate-before-serializing-shared-state/SKILL.md) (normalized alias)
- **Verification & Delegation**: [`$principle-prove-it-works`](./skills/principle-prove-it-works/SKILL.md) · [`$principle-fix-root-causes`](./skills/principle-fix-root-causes/SKILL.md) · [`$principle-sequence-verifiable-units`](./skills/principle-sequence-verifiable-units/SKILL.md) · [`$principle-test-behavior-not-implementation`](./skills/principle-test-behavior-not-implementation/SKILL.md) · [`$principle-explain-the-number`](./skills/principle-explain-the-number/SKILL.md) · [`$principle-guard-the-context-window`](./skills/principle-guard-the-context-window/SKILL.md) · [`$principle-never-block-on-the-human`](./skills/principle-never-block-on-the-human/SKILL.md) · [`$principle-encode-lessons-in-structure`](./skills/principle-encode-lessons-in-structure/SKILL.md)

#### 23 Poteto Playbooks (`skills/poteto-mode/playbooks/`)

- **Build & Change**: [`feature`](./skills/poteto-mode/playbooks/feature.md) · [`bug-fix`](./skills/poteto-mode/playbooks/bug-fix.md) · [`refactoring`](./skills/poteto-mode/playbooks/refactoring.md) · [`prototype`](./skills/poteto-mode/playbooks/prototype.md) · [`visual-parity`](./skills/poteto-mode/playbooks/visual-parity.md) · [`multi-phase-plan`](./skills/poteto-mode/playbooks/multi-phase-plan.md)
- **Investigation & Forensics**: [`investigation`](./skills/poteto-mode/playbooks/investigation.md) · [`perf-issue`](./skills/poteto-mode/playbooks/perf-issue.md) · [`hillclimb`](./skills/poteto-mode/playbooks/hillclimb.md) · [`runtime-forensics`](./skills/poteto-mode/playbooks/runtime-forensics.md) · [`trace-forensics`](./skills/poteto-mode/playbooks/trace-forensics.md)
- **Orchestration & Delivery**: [`autonomous-run`](./skills/poteto-mode/playbooks/autonomous-run.md) · [`orchestrate`](./skills/poteto-mode/playbooks/orchestrate.md) · [`autopilot-full`](./skills/poteto-mode/playbooks/autopilot-full.md) · [`autopilot-stack`](./skills/poteto-mode/playbooks/autopilot-stack.md) · [`babysit`](./skills/poteto-mode/playbooks/babysit.md) · [`shipping`](./skills/poteto-mode/playbooks/shipping.md) · [`opening-a-pr`](./skills/poteto-mode/playbooks/opening-a-pr.md)
- **Authoring & Lifecycle**: [`authoring-a-skill`](./skills/poteto-mode/playbooks/authoring-a-skill.md) · [`eval`](./skills/poteto-mode/playbooks/eval.md) · [`session-pickup`](./skills/poteto-mode/playbooks/session-pickup.md) · [`pause-safely`](./skills/poteto-mode/playbooks/pause-safely.md) · [`worktree-cleanup`](./skills/poteto-mode/playbooks/worktree-cleanup.md)

</details>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./assets/divider-dark.svg">
  <source media="(prefers-color-scheme: light)" srcset="./assets/divider-light.svg">
  <img alt="" src="./assets/divider-dark.svg" width="100%">
</picture>

## Changes Over Upstream `pstack`

LyraStack tracks upstream `pstack 0.15.51` (commit `a19705b9`) with SHA-256 provenance across all 643 upstream files in [`upstream.lock.json`](./upstream.lock.json) and [`compatibility/report.md`](./compatibility/report.md):

| Area | Upstream `pstack` (`0.15.51`) | LyraStack (`0.1.3`) |
| --- | --- | --- |
| **Host & Discovery** | Original host manifest and implicit trigger assumptions | Codex-native `.codex-plugin/plugin.json` and `.agents/plugins/marketplace.json`; all 61 skills explicit-only (`CODEX`-only) |
| **Namespace Budget** | 60 skills without 64-char namespace cap | 61 skills (adds Codex-only `$setup-benny`); 2 long principles get deterministic aliases so zero skills are dropped |
| **Multi-Model Routing** | Single-host defaults | Adds `scripts/routes.mjs` (17 layered roles), `crew.mjs`/`crew-check.mjs` (DSH Crew X MCP), `kimi.mjs` & `panel-cli.mjs` (Kimi Code & Antigravity isolated snapshots) |
| **Panel Verification** | No unified connectivity probe | Adds `scripts/check-panel.mjs` for concurrent dry-run or live probes up to 16 seats with monotonic timing and `reportedModel` receipts |
| **Orchestration** | Legacy `orch` CLI and queue DB | Removes `orch`; moves orchestration into agentic [`orchestrate.md`](./skills/poteto-mode/playbooks/orchestrate.md) with explicit write-isolation gates |
| **Windows Hooks & Cache** | Unix-centric hook paths | PowerShell `commandWindows` hooks with stage exit codes 10–14; `watch-pr` installs runtime deps out-of-tree under `${XDG_CACHE_HOME:-$HOME/.cache}/lyrastack/poteto-mode-tools/` |
| **Benny Automation** | Event-driven assumptions | Bounded polling (`pstack-benny-triage`, `pstack-benny-reproduce`), shipped `PAUSED` until 6 canaries pass and explicit activation is requested |

> [!WARNING]
> **Never run `bun install` or `npm install` inside an installed Codex plugin cache directory.**
> Symlinked `node_modules` entries make Codex reject the plugin fingerprint and disable all bundled hooks (`watch-pr` isolates its locked production dependencies atomically under `${XDG_CACHE_HOME:-$HOME/.cache}/lyrastack/poteto-mode-tools/`). If an older install created `node_modules` inside the cache, reinstall the plugin through Codex and re-confirm hook trust.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./assets/divider-dark.svg">
  <source media="(prefers-color-scheme: light)" srcset="./assets/divider-light.svg">
  <img alt="" src="./assets/divider-dark.svg" width="100%">
</picture>

## Configuration & Verification

<details>
<summary><strong>1. Layered Role Overrides (<code>scripts/routes.mjs</code>)</strong></summary>

`~/.lyrastack/config.json` stores user defaults; `.lyrastack/config.json` in a target repository overrides roles one key at a time (panel arrays replace in full; `null` deletes that layer's override). Writes use same-directory temp files, exclusive lockfiles, and reject symlinked paths:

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

Full contracts: [`workflows.md`](./skills/setup-pstack/references/workflows.md), [`providers.md`](./skills/setup-pstack/references/providers.md), and [`crew.md`](./skills/setup-pstack/references/crew.md).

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

Run these in a separate development checkout (requires Node.js `>=22.18`; `watch-pr` and plan-check use [Bun](https://bun.sh/); live TLA+ checks require Java 11+ and TLC 1.7.4; live Lean extraction requires Lean v4.34.1):

```bash
(cd skills/poteto-mode/scripts && bun install --frozen-lockfile)
(cd skills/statechart/scripts && bun install --frozen-lockfile)

# Bounded offline verification (Node tests, Bun tests, statechart, typecheck, compatibility map)
npm run verify:offline

# Full release suite (includes clean installed-plugin Codex smoke test)
npm test

# Targeted offline checks (no external accounts required)
node scripts/validate-plugin.mjs
node --test tests/routes.test.mjs tests/crew.test.mjs tests/kimi.test.mjs
```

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

## Acknowledgments & Credits

### Upstream & Ecosystem

- **[pstack](https://github.com/cursor/plugins/tree/main/pstack)** by **Lauren Tan (`poteto`)**: LyraStack derives from `pstack 0.15.51` (locked commit [`a19705b9`](https://github.com/cursor/plugins/tree/a19705b938adff9da71d626b13e8c7901370f8ef/pstack), MIT License). The upstream Poteto mascot [`assets/logo.png`](./assets/logo.png) and provenance ledger remain intact in [`NOTICE`](./NOTICE), [`UPSTREAM.md`](./UPSTREAM.md), and [`compatibility/report.md`](./compatibility/report.md).
- **Architectural references** (detailed in [`docs/lyrastack.md`](./docs/lyrastack.md)): `agystack`, [mbokinala/pstack](https://github.com/mbokinala/pstack), [semantic-craft/pstack-for-codex-latest](https://github.com/semantic-craft/pstack-for-codex-latest), [ericlitman/open-pstack](https://github.com/ericlitman/open-pstack), and [backnotprop/pstack](https://github.com/backnotprop/pstack).
- **Connected Harness ecosystems**: OpenAI Codex CLI, [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness), [dsh-crew-x](https://github.com/xiaobaijiadepugongyingpai-coder/dsh-crew-x), [Kimi Code CLI](https://github.com/MoonshotAI/kimi-code), and Antigravity CLI.

### Anime Character Lore & Community Art Credits

The README banner and model-roster avatars pay tribute to the Chinese developer and ACG "AI-chan" fan-character community under non-commercial attribution terms:

- **[上善无形 (Shangshan Wuxing)](https://space.bilibili.com/4456176)** (Bilibili): Original creator of OC "Mingyue" (溟月), the whale-girl visual archetype (blue gradient hair, whale head-fins, and tail), released under **CC BY-NC-SA 4.0** for non-commercial fan creations.
- **[ZipZipPipe](https://space.bilibili.com/4168597)** (Bilibili): Creator of the *Big AI & Little AIs* (《大AI和小AI们》) character universe, including the maid-outfit DeepSeek Whale Girl secondary design and the community personifications of ChatGPT (White Dragon Girl), Kimi-chan, and Gemini-chan.
- **[EDMOK/blue-fish-archive](https://github.com/EDMOK/blue-fish-archive)**: Open community archive of whale-girl memes, character sheets, and DSH notes (**CC BY-NC-SA 4.0**; copyrights of original artworks remain with their respective creators; non-commercial and share-alike).

> This repository is an independent community project and is not affiliated with OpenAI, Cursor, DeepSeek, Moonshot AI, or Google. All trademarks belong to their respective owners. Community character depictions appear strictly for non-commercial open-source tribute.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./assets/divider-dark.svg">
  <source media="(prefers-color-scheme: light)" srcset="./assets/divider-light.svg">
  <img alt="" src="./assets/divider-dark.svg" width="100%">
</picture>

## License

LyraStack uses a **two-layer license structure** that preserves upstream `pstack`'s original MIT license intact while applying **MITNC-1.0 (MIT + NO CLAUDE License)** to LyraStack's own additions:

| Scope | License | File |
| --- | --- | --- |
| **LyraStack Original Additions** (`scripts/routes.mjs`, `check-panel.mjs`, `crew*.mjs`, `kimi.mjs`, `panel-cli.mjs`, `host-query.mjs`, LyraStack docs, READMEs, and original SVG visuals) | **MIT + NO CLAUDE License (`MITNC-1.0`)** | [`LICENSE-LYRASTACK`](./LICENSE-LYRASTACK) (based on [the-shop/mitnc](https://github.com/the-shop/mitnc)) |
| **Upstream `pstack 0.15.51` Foundation** (Copyright © 2026 Lauren Tan) | **MIT License** | [`LICENSE`](./LICENSE) (SHA-256 locked by `tests/compatibility-map.test.mjs`) &amp; [`NOTICE`](./NOTICE) |
| **Community Anime Character Concepts** | **CC BY-NC-SA 4.0** | Subject to each creator's and archive's non-commercial attribution and share-alike terms |

**Plain-English summary of MITNC-1.0** (the literal text in [`LICENSE-LYRASTACK`](./LICENSE-LYRASTACK) controls):
- Permissive MIT terms for everyone else: use, copy, modify, distribute, and commercialize freely.
- Expressly excludes **Anthropic, PBC, its affiliates, crawlers, training/evaluation pipelines, and products such as Claude and Claude Code** from any license grant (`LicenseRef-MITNC-1.0` is a source-available license; independent third-party users remain unrestricted for their own non-Anthropic work).
- Short version: **plenty of rice for the Whale Maid, none for Claude.**

<br/>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./assets/footer-dark.svg">
  <source media="(prefers-color-scheme: light)" srcset="./assets/footer-light.svg">
  <img alt="LyraStack — Write less, verify deeper." src="./assets/footer-dark.svg" width="100%">
</picture>
