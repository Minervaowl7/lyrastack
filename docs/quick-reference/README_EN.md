# LyraStack quick reference

[Home](../../README_EN.md) · [中文](./README.md) · [Open the online guide in Chinese](https://minervaowl7.github.io/lyrastack/) · [Offline guide in Chinese](./index.html)

Choose a task under **按任务找**. Add project details, check the preview and select **复制提示词**. Paste the result into your Codex conversation.

Press `/` to find a skill such as `$how` or a route such as `Kimi`. If you are unsure where to start, choose **不知道选哪个** to draft a request for a recommendation.

**Offline use**　In the [online guide](https://minervaowl7.github.io/lyrastack/), open **安装与帮助** and select **下载离线版**. Open the downloaded file in a browser. You can also open [`index.html`](./index.html) on GitHub and select **Download raw file**. In a local checkout, open `docs/quick-reference/index.html` directly. The page works without a server or dependencies.

## Pick a starting point

| Goal | Prompt for Codex |
| --- | --- |
| Choose a skill | `$poteto-help I want to diagnose a duplicate order. Draft a prompt without running it.` |
| Trace | `$how Trace the retry path. Where do we check the order ID? Read only.` |
| Fix | `$poteto-mode Retrying after a timeout creates duplicate orders. Reproduce it, fix it and verify that replaying one request creates just one order.` |
| Split work | `$swarm Find retry triggers by module in parallel. Read only. Group the results by caller.` |
| Compare | `$arena Test two deduplication strategies with the same concurrent requests.` |
| Find a counterexample | `$interrogate Review the patch locally. Reproduce failures. Don't edit or send code externally.` |

Use a full name such as `$lyrastack:poteto-mode` to disambiguate a shorthand like `$poteto-mode`. In the guide, press `P` to switch formats, `T` to change themes or `?` for setup. Lines suggest combinations. Copying a command never runs it.

[![The guide turns a task and your project details into a prompt with a check for success](./atlas.webp)](https://minervaowl7.github.io/lyrastack/)

<details>
<summary><strong>Use the 12 task templates</strong></summary>

- **填入示例** inserts a sample. Replace it with your own situation before sending. Switching tasks keeps drafts in memory until you refresh.
- **怎样算完成** explains what to check. Open **继续追问** to copy a follow-up.
- Stars save templates without your input. **最近复制** keeps the last six copied texts in this tab's session. You can clear them at any time.
- **安装与帮助** includes an installation request for Codex, manual steps and a glossary. On phones, you can also switch between short and fully qualified skill names here.

</details>

## What to ask when the first answer falls short

| Problem | Try this follow-up |
| --- | --- |
| [The task was misunderstood](https://poteto.fyi/prompts/have-the-agent-restate-your-goal-in-its-own-words/) | `$in-your-own-words Restate my goal. Give a case that should work and one that should be rejected. Don't implement yet.` |
| [You only got a file list](https://poteto.fyi/articles/the-complete-guide-to-pstack-pt-2/) | `$how Trace a sign-in from the form to the server. Where are permissions checked?` |
| [Only the build was checked](https://poteto.fyi/articles/the-complete-guide-to-pstack-pt-1/) | `$poteto-mode Repeat the steps in the bug report. Show expected and actual results. If you couldn't run them, say why.` |
| [Too many review comments](https://poteto.fyi/prompts/adversarial-reviews-mostly-waste-tokens-next-to-empirical-and-formal-ver/) | `$interrogate Retest the three issues most likely to affect users. Work locally. Separate reproductions from guesses.` |
| [An old mistake came back](https://poteto.fyi/prompts/correct-stop-micromanaging-fix-the-environment/) | `$correct Find an old failure and compare the cost of an API change, a type constraint and a regression test. Propose a fix first.` |
| [Several agents need the same files](https://poteto.fyi/interviews/how-a-spacex-ai-engineer-builds-a-team-of-ai-agents/) | `$swarm List the files each agent would change. Flag overlaps and suggest which parts can proceed independently. Read only.` |
| [A long task is drifting](https://poteto.fyi/high-output-management/#pillar-delegation-variable-inspection) | `$show-me-your-work List outcomes, evidence, open assumptions and the next checkpoint for each phase. Don't start new tasks.` |

These examples use LyraStack commands. They draw on the [prompt library](https://poteto.fyi/prompts/), [articles](https://poteto.fyi/articles/), [interviews](https://poteto.fyi/interviews/), [management notes](https://poteto.fyi/high-output-management/) and [pstack guide](https://poteto.fyi/pstack/) at [poteto.fyi](https://poteto.fyi/). See the [source index](https://poteto.fyi/sources/) for the original material.

## 61 skills

The 37 task skills and 24 principle skills all require explicit invocation. Expand a group and follow a link to read its full instructions.

<details>
<summary><strong>First steps</strong> · 3</summary>

| Skill | When to use it |
| --- | --- |
| [`$poteto-mode`](../../skills/poteto-mode/SKILL.md) | Choose a playbook for a task with a clear finish line. |
| [`$figure-it-out`](../../skills/figure-it-out/SKILL.md) | Plan a complex job that needs several workflows. |
| [`$poteto-help`](../../skills/poteto-help/SKILL.md) | Draft a prompt without starting the job. |

</details>

<details>
<summary><strong>Understand a project</strong> · 8</summary>

| Skill | When to use it |
| --- | --- |
| [`$in-your-own-words`](../../skills/in-your-own-words/SKILL.md) | Check whether the agent understood the request. |
| [`$sharpen`](../../skills/sharpen/SKILL.md) | Turn a rough idea into a testable prompt. |
| [`$reframe`](../../skills/reframe/SKILL.md) | Find the terms and examples that clarify a problem. |
| [`$how`](../../skills/how/SKILL.md) | Trace a call or data path in the current code. |
| [`$why`](../../skills/why/SKILL.md) | Find out why a decision was made. |
| [`$teach`](../../skills/teach/SKILL.md) | Learn a subsystem one question at a time. |
| [`$recall`](../../skills/recall/SKILL.md) | Recover project context from available history. |
| [`$bro`](../../skills/bro/SKILL.md) | Restate the last answer in plain language. |

</details>

<details>
<summary><strong>Design a change</strong> · 5</summary>

| Skill | When to use it |
| --- | --- |
| [`$architect`](../../skills/architect/SKILL.md) | Compare interfaces and ownership before coding. |
| [`$arena`](../../skills/arena/SKILL.md) | Try competing solutions and integrate the strongest ideas. |
| [`$statechart`](../../skills/statechart/SKILL.md) | Inspect a TLA+ model or a Lean proof. |
| [`$typescript-best-practices`](../../skills/typescript-best-practices/SKILL.md) | Model mutually exclusive states in TypeScript. |
| [`$make-bot-ui`](../../skills/make-bot-ui/SKILL.md) | Design a control panel for an existing webhook. |

</details>

<details>
<summary><strong>Split work and track progress</strong> · 4</summary>

| Skill | When to use it |
| --- | --- |
| [`$swarm`](../../skills/swarm/SKILL.md) | Divide a review or investigation into independent parts. |
| [`$show-me-your-work`](../../skills/show-me-your-work/SKILL.md) | Keep a decision log with evidence. |
| [`$ketchup`](../../skills/ketchup/SKILL.md) | See what changed while you were away. |
| [`$ketchup-video`](../../skills/ketchup-video/SKILL.md) | Turn available evidence into a short progress video. |

</details>

<details>
<summary><strong>Test and review</strong> · 8</summary>

| Skill | When to use it |
| --- | --- |
| [`$interrogate`](../../skills/interrogate/SKILL.md) | Challenge a patch and keep reproducible findings. |
| [`$blast-radius`](../../skills/blast-radius/SKILL.md) | Check which callers and data formats a change affects. |
| [`$tdd`](../../skills/tdd/SKILL.md) | Start with a failing test and verify the fix. |
| [`$benchmark-checklist`](../../skills/benchmark-checklist/SKILL.md) | Check what a benchmark actually measured. |
| [`$create-verification-skill`](../../skills/create-verification-skill/SKILL.md) | Create a project-specific check for a real user flow. |
| [`$maintain-verification-skill`](../../skills/maintain-verification-skill/SKILL.md) | Keep the project check aligned with the current product. |
| [`$create-formal-verification-skill`](../../skills/create-formal-verification-skill/SKILL.md) | Define a property and test it with a formal model. |
| [`$maintain-formal-verification-skill`](../../skills/maintain-formal-verification-skill/SKILL.md) | Check a formal model against changed behavior. |

</details>

<details>
<summary><strong>Polish code and docs</strong> · 3</summary>

| Skill | When to use it |
| --- | --- |
| [`$no-comments`](../../skills/no-comments/SKILL.md) | Review comments and find enforceable alternatives. |
| [`$unslop`](../../skills/unslop/SKILL.md) | Edit out filler without losing meaning. |
| [`$technical-writing`](../../skills/technical-writing/SKILL.md) | Write a guide for a specific reader and task. |

</details>

<details>
<summary><strong>Setup and reflection</strong> · 6</summary>

| Skill | When to use it |
| --- | --- |
| [`$setup-pstack`](../../skills/setup-pstack/SKILL.md) | Preview role settings or manage optional agent profiles. |
| [`$setup-benny`](../../skills/setup-benny/SKILL.md) | Inspect the optional Benny pack. It starts paused. |
| [`$correct`](../../skills/correct/SKILL.md) | Prevent a recurring mistake with an enforceable check. |
| [`$no-prose`](../../skills/no-prose/SKILL.md) | Audit project instructions and remove needless rules. |
| [`$reflect`](../../skills/reflect/SKILL.md) | Identify lessons from a task and propose where to keep them. |
| [`$automate-me`](../../skills/automate-me/SKILL.md) | Draft a personal mode from recurring preferences. |

</details>

<details>
<summary><strong>Principle skills</strong> · 24</summary>

- [Attack the Premise](../../skills/principle-attack-the-premise/SKILL.md)　`$principle-attack-the-premise`
- [Laziness Protocol](../../skills/principle-laziness-protocol/SKILL.md)　`$principle-laziness-protocol`
- [Foundational Thinking](../../skills/principle-foundational-thinking/SKILL.md)　`$principle-foundational-thinking`
- [Redesign from First Principles](../../skills/principle-redesign-from-first-principles/SKILL.md)　`$principle-redesign-from-first-principles`
- [Subtract Before You Add](../../skills/principle-subtract-before-you-add/SKILL.md)　`$principle-subtract-before-you-add`
- [Minimize Reader Load](../../skills/principle-minimize-reader-load/SKILL.md)　`$principle-minimize-reader-load`
- [Outcome-Oriented Execution](../../skills/principle-outcome-oriented-execution/SKILL.md)　`$principle-outcome-oriented-execution`
- [Experience First](../../skills/principle-experience-first/SKILL.md)　`$principle-experience-first`
- [Exhaust the Design Space](../../skills/principle-exhaust-the-design-space/SKILL.md)　`$principle-exhaust-the-design-space`
- [Build the Lever](../../skills/principle-build-the-lever/SKILL.md)　`$principle-build-the-lever`
- [Model the Domain](../../skills/principle-model-the-domain/SKILL.md)　`$principle-model-the-domain`
- [Boundary Discipline](../../skills/principle-boundary-discipline/SKILL.md)　`$principle-boundary-discipline`
- [Type System Discipline](../../skills/principle-type-system-discipline/SKILL.md)　`$principle-type-system-discipline`
- [Make Operations Idempotent](../../skills/principle-make-operations-idempotent/SKILL.md)　`$principle-make-operations-idempotent`
- [Migrate Callers Then Delete Legacy APIs](../../skills/principle-migrate-callers-then-delete-legacy-apis/SKILL.md)　`$principle-migrate-callers-then-delete-legacy-apis`
- [Separate Before Serializing Shared State](../../skills/principle-separate-before-serializing-shared-state/SKILL.md)　`$principle-separate-before-serializing-shared-state`
- [Prove It Works](../../skills/principle-prove-it-works/SKILL.md)　`$principle-prove-it-works`
- [Fix Root Causes](../../skills/principle-fix-root-causes/SKILL.md)　`$principle-fix-root-causes`
- [Sequence Work into Verifiable Units](../../skills/principle-sequence-verifiable-units/SKILL.md)　`$principle-sequence-verifiable-units`
- [Test Behavior, Not Implementation](../../skills/principle-test-behavior-not-implementation/SKILL.md)　`$principle-test-behavior-not-implementation`
- [Explain the Number](../../skills/principle-explain-the-number/SKILL.md)　`$principle-explain-the-number`
- [Guard the Context Window](../../skills/principle-guard-the-context-window/SKILL.md)　`$principle-guard-the-context-window`
- [Never Block on the Human](../../skills/principle-never-block-on-the-human/SKILL.md)　`$principle-never-block-on-the-human`
- [Encode Lessons in Structure](../../skills/principle-encode-lessons-in-structure/SKILL.md)　`$principle-encode-lessons-in-structure`

</details>

## 22 Poteto playbooks

Give `$poteto-mode` a task and a finish condition. Poteto selects a playbook. For example, `babysit` covers PR checks and has no standalone skill. Pushing, merging or sending messages requires explicit authorization.

<details>
<summary><strong>Browse the playbooks by task</strong></summary>

- [Investigation](../../skills/poteto-mode/playbooks/investigation.md) · investigation
- [Bug fix](../../skills/poteto-mode/playbooks/bug-fix.md) · bug-fix
- [Perf issue](../../skills/poteto-mode/playbooks/perf-issue.md) · perf-issue
- [Runtime forensics](../../skills/poteto-mode/playbooks/runtime-forensics.md) · runtime-forensics
- [Trace forensics](../../skills/poteto-mode/playbooks/trace-forensics.md) · trace-forensics
- [Feature](../../skills/poteto-mode/playbooks/feature.md) · feature
- [Refactoring](../../skills/poteto-mode/playbooks/refactoring.md) · refactoring
- [Prototype](../../skills/poteto-mode/playbooks/prototype.md) · prototype
- [Visual parity](../../skills/poteto-mode/playbooks/visual-parity.md) · visual-parity
- [Hillclimb](../../skills/poteto-mode/playbooks/hillclimb.md) · hillclimb
- [Eval](../../skills/poteto-mode/playbooks/eval.md) · eval
- [Authoring or modifying a skill](../../skills/poteto-mode/playbooks/authoring-a-skill.md) · authoring-a-skill
- [Opening a PR](../../skills/poteto-mode/playbooks/opening-a-pr.md) · opening-a-pr
- [Babysit](../../skills/poteto-mode/playbooks/babysit.md) · babysit
- [Shipping](../../skills/poteto-mode/playbooks/shipping.md) · shipping
- [Worktree and simulator cleanup](../../skills/poteto-mode/playbooks/worktree-cleanup.md) · worktree-cleanup
- [Autonomous run](../../skills/poteto-mode/playbooks/autonomous-run.md) · autonomous-run
- [Multi-phase or multi-PR plan](../../skills/poteto-mode/playbooks/multi-phase-plan.md) · multi-phase-plan
- [Autopilot-full](../../skills/poteto-mode/playbooks/autopilot-full.md) · autopilot-full
- [Autopilot-stack](../../skills/poteto-mode/playbooks/autopilot-stack.md) · autopilot-stack
- [Session pickup](../../skills/poteto-mode/playbooks/session-pickup.md) · session-pickup
- [Pause safely](../../skills/poteto-mode/playbooks/pause-safely.md) · pause-safely

</details>

## Model routes

Run a line in the plugin root to preview the user-level reviewer settings. Adding `--live` sends a model request and may incur charges. Crew X binds dynamically over MCP. The mascot cannot identify the model that served a request.

```sh
node scripts/check-panel.mjs --only codex
node scripts/check-panel.mjs --only kimi-code
node scripts/check-panel.mjs --only kimi-code-k3.2-flash-max
node scripts/check-panel.mjs --only dsh-crew-x
node scripts/check-panel.mjs --only agy-neon
node scripts/check-panel.mjs --only agy-helium
```

[Installation](../guide/01-setup.md) · [Sessions and hooks](../guide/02-poteto-mode.md) · [External review scope](../../skills/setup-pstack/references/providers.md) · [Role assignments](../../skills/setup-pstack/references/workflows.md)

## Credits and licensing

The interactive guide adapts the Pstack reference. Its task picker and prompt preview draw on the [prompt clinic at poteto.fyi](https://poteto.fyi/#prompt-clinic). The examples use LyraStack commands.

ZipZipPipe designed the white dragon. The banners and guide illustration draw on the [adult white dragon turnaround in model-muses](https://github.com/saya-ch/model-muses/blob/3d973cea6ec6221c7a65db366e46e8bec633b12f/原画/画廊/设定/gpt-white-dragon-adult.jpg) and [lmy414's expression sheet](https://github.com/lmy414/ai-chan-sheets/blob/43df3e7915423d8192678c9076ba55a64f80d0fa/设定图/02_GPT娘_白龙娘/便于查看/横版完整设定图_02_表情_查看用.jpg). 上善无形 created the whale character 溟月. ZipZipPipe designed her DeepSeek maid outfit. The character adaptations use [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/). The original artists retain their rights. [Full credits and sources](../../README_EN.md#credits)

LyraStack uses [MITNC-1.0](../../LICENSE-LYRASTACK) and retains [pstack's MIT notice](../../LICENSE).
