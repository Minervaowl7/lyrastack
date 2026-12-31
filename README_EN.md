<h1 align="center">
  <picture>
    <source media="(max-width: 600px) and (prefers-color-scheme: dark)" srcset="./assets/lyra/night-shift-small.webp">
    <source media="(max-width: 600px)" srcset="./assets/lyra/day-shift-small.webp">
    <source media="(prefers-color-scheme: dark)" srcset="./assets/lyra/night-shift.webp">
    <img src="./assets/lyra/day-shift.webp" alt="LyraStack · pstack × Codex | The white dragon writes code on her laptop by the observatory window." width="100%">
  </picture>
</h1>

<p align="center"><strong>LyraStack is a fork of <a href="./UPSTREAM.md">pstack</a> reworked for Codex.</strong><br>The white dragon fixes bugs with Poteto. Other models can review the patch.</p>

<p align="center">
  <a href="./.codex-plugin/plugin.json"><img src="./assets/lyra/version.svg" height="24" alt="LyraStack v0.5.0"></a>
  <a href="./skills/"><img src="./assets/lyra/skills.svg" height="24" alt="61 Skills · 22 Playbooks"></a>
  <a href="./LICENSE-LYRASTACK"><img src="./assets/lyra/license.svg" height="24" alt="MITNC-1.0"></a>
</p>

<p align="center"><a href="./README.md">中文</a> · <strong>English</strong>　<a href="#install">Install</a> · <a href="#poteto-mode">Poteto</a> · <a href="#meet-the-review-panel">Cast</a> · <a href="https://minervaowl7.github.io/lyrastack/">Online guide in Chinese</a></p>

## Install

You'll need a Codex CLI with `codex plugin` and Node.js 22.18 or later. If an older pstack plugin is active, disable it first to avoid duplicate triggers.

<details>
<summary><strong>Ask Codex to install it</strong></summary>

```text
Install LyraStack from
https://github.com/Minervaowl7/lyrastack
Read docs/guide/01-setup.md and
docs/lyrastack.md first.
Follow the guide to add the marketplace
and install the plugin. Check it with
codex plugin list --json
In the plugin root, run these previews
node scripts/doctor.mjs
node scripts/routes.mjs preview --preset portable
Keep my roles, agent profiles and
hook trust settings unchanged.
Use no external models. Tell me how
to try it in a new task.
```

</details>

**1.** Run these commands in your terminal. Look for `lyrastack@lyrastack-local` in the list of installed plugins.

```sh
codex plugin marketplace add https://github.com/Minervaowl7/lyrastack
codex plugin add lyrastack@lyrastack-local
codex plugin list --json
```

**2.** Start a new Codex task in your project. Choose `portable` to inherit the parent model. Review the changes before applying them.

```text
$lyrastack:setup-pstack
Preview portable. Keep my settings.
```

**3.** Try a read-only investigation in the same task.

```text
$poteto-mode How do I run tests here?
Cite the source. Don't run tests,
edit files or call external models.
```

For a local install, extract the [release archive](https://github.com/Minervaowl7/lyrastack/releases/latest) into a clean directory. Run `codex plugin marketplace add "$PWD"` there in place of the first command. Keep development dependencies out of that directory.

For cross-turn persistence, review the five LyraStack hooks in `/hooks` after installation and upgrades. Changes to the bundle can invalidate approval even when the commands stay the same. [Check the installed copy](./docs/guide/02-poteto-mode.md#check-windows-hook-failures).

## What changed for Codex

[pstack 0.15.51](./UPSTREAM.md) already had Poteto, parallel proposals and cross-review. Three changes matter when you use LyraStack in Codex.

- **Invocation.** The [Codex plugin](./.codex-plugin/plugin.json) registers skills under names such as `$lyrastack:poteto-mode`. Trusted hooks keep state per session and project. Windows users can [check hook exit codes](./docs/guide/02-poteto-mode.md#check-windows-hook-failures).
- **Assignments.** [Ten workflow roles](./scripts/routes.mjs) cover seven single assignments and three panels. A project can override one role. Named agents are optional. External providers can join panels only.
- **Review scope.** For a [branch review](./skills/setup-pstack/references/providers.md), `--base` adds the patch from the merge base. The receipt includes the patch's SHA-256 digest so you can compare what each reviewer saw. A `snapshot` receipt covers the current files alone.

[Codex adaptation notes](./docs/codex-adaptation.md) · [Setup guide in Chinese](./docs/lyrastack.md) · [Full tutorial](./docs/guide/README.md)

## Poteto Mode

Start your request with `$poteto-mode`. Describe the symptom, the scope of the fix and the check that will settle it.

```text
$poteto-mode Retrying an order after
a timeout creates a duplicate.
Reproduce it and add a regression test.
Fix it. Replay the original request.
Verify it creates just one order
and new requests still work.
Test locally. Don't commit.
```

Poteto picks the [bug fix playbook](./skills/poteto-mode/playbooks/bug-fix.md). It reproduces the failure and retests the same path after the fix. To investigate first, ask for a read-only trace of the retry path.

> [!TIP]
> An explicit invocation works for this turn. Look for a trusted hook's `Poteto sticky receipt` before relying on it in later turns. Without one, invoke it again. Send `disable $poteto-mode` on its own to clear the mode for this session.

### Pick a skill for the job

<table>
  <tr><th width="116">Task</th><th align="left">What to ask Codex</th></tr>
  <tr><td align="center">Trace</td><td><a href="./skills/how/SKILL.md"><code>$how</code></a> Trace a retry. Where do we check the order ID?</td></tr>
  <tr><td align="center">Delegate</td><td><a href="./skills/swarm/SKILL.md"><code>$swarm</code></a> Split the search by module. List the entry points that retry.</td></tr>
  <tr><td align="center">Compare</td><td><a href="./skills/arena/SKILL.md"><code>$arena</code></a> Try two fixes. Compare concurrency tests and migration costs.</td></tr>
  <tr><td align="center">Review</td><td><a href="./skills/interrogate/SKILL.md"><code>$interrogate</code></a> Find a request that duplicates the order. Report only bugs you can reproduce.</td></tr>
</table>

All [61 skills](./skills/) require explicit invocation, including [24 engineering principles](./docs/guide/08-principles.md). Poteto selects a sequence of steps from [22 playbooks](./skills/poteto-mode/playbooks/).

Unsure which skill to use? Open the [online guide in Chinese](https://minervaowl7.github.io/lyrastack/) or ask [`$poteto-help`](./skills/poteto-help/SKILL.md). Choose one of 12 tasks, add your details and copy the prompt. Each task explains what to verify.

[Skill index](./docs/quick-reference/README_EN.md) · [Offline guide in Chinese](./docs/quick-reference/index.html)

## Meet the review panel

The white dragon represents the native Codex agent. She leads the fix and can also review patches. Run this in the plugin root to list reviewers with an explicit Codex model and reasoning effort.

```sh
node scripts/check-panel.mjs --only codex
```

The preview reads settings only. With the `portable` preset, reviewers inherit the parent model (`inherit-parent`). In that case, `--only codex` returns `NO_MATCHING_PROVIDER` because no reviewer names a specific model. This command doesn't test whether Codex is installed or running.

<table>
  <tr>
    <td align="center" width="88" valign="middle"><img width="64" src="./assets/avatars/dragon-chatgpt.png" alt="ChatGPT · White dragon"></td>
    <td><strong>ChatGPT · White dragon</strong>　Codex<br>“Show me how to reproduce it.” She traces the retry and replays the request after the fix.<br><code>codex</code></td>
  </tr>
  <tr>
    <td align="center" width="88" valign="middle"><img width="64" src="./assets/avatars/kimi-flute.png" alt="Kimi · Moon flutist"></td>
    <td><strong>Kimi · Moon flutist</strong>　Kimi Code<br>“Specs on the left, flute on the right.” Check a long spec for a missing condition.<br><code>kimi-code</code> · <code>kimi-code-k3.2-flash-max</code></td>
  </tr>
  <tr>
    <td align="center" width="88" valign="middle"><img width="64" src="./assets/avatars/whale-deepseek.png" alt="DeepSeek · Big Blue"></td>
    <td><strong>DeepSeek · Big Blue</strong>　DSH Crew X<br>Suggest a repro over read-only MCP. The live Crew binding determines the model.<br><code>dsh-crew-x</code></td>
  </tr>
  <tr>
    <td align="center" width="88" valign="middle"><img width="64" src="./assets/avatars/gemini-star.png" alt="Gemini · Twin stars"></td>
    <td><strong>Gemini · Twin stars</strong>　Antigravity<br>“What if I click twice in a millisecond?” Check races in a temporary copy and suggest a repro.<br><code>agy-neon</code> · <code>agy-helium</code></td>
  </tr>
</table>

Replace `codex` with another ID from the table. The preview reads `interrogate reviewers` from your user settings by default. Add `--project-root .` to include overrides in the current project. Mascots identify routes. Check the [provider registry](./scripts/provider-registry.mjs) for defaults and the run record for the model that answered.

<details>
<summary><strong>Watch a local Crew X preview and find commands for every route</strong></summary>

<picture>
  <source media="(prefers-reduced-motion: reduce)" srcset="./assets/lyra/panel.png">
  <img src="./assets/lyra/panel.gif" width="100%" alt="The example has one dsh-crew-x reviewer and live is false">
</picture>

This recording uses a local example with one Crew X seat. `live: false` means it read the settings without sending a request. [VHS tape](./assets/lyra/panel.tape)

Pick one line to preview a specific route.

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
> Configuring a role grants no permission to share code. Kimi and Antigravity use temporary copies that include uncommitted changes and new, non-ignored files by default. There is no OS or network isolation. Before a branch review, confirm you can share the whole snapshot and the patch, including deleted lines. [External providers](./skills/setup-pstack/references/providers.md)

## Who reviews the patch

With `$arena`, several agents try the same task in separate directories or worktrees. The first eligible judge gets the job only if its model family is known to differ from the parent's. If no judge qualifies, the parent reports the gap. The parent makes the final choice, integrates the changes and checks the result.

`$interrogate` asks a different question. Who can break this patch? Reviewers propose a reproduction. The parent reruns it independently, reports confirmed failures and lists gaps in coverage. The diagram shows the available routes, subject to configuration.

<p align="center">
<picture>
  <source media="(max-width: 600px)" srcset="./assets/lyra/flow-en-small.svg">
  <img src="./assets/lyra/flow-en.svg" width="100%" alt="Illustration. Reviewers depend on the configuration. The parent reruns the repros.">
</picture>
</p>

<details>
<summary><strong>Pick a preset, override a role or troubleshoot an empty panel</strong></summary>

Run `$lyrastack:setup-pstack` to choose a [workflow preset](./skills/setup-pstack/references/workflows.md).

| Preset | Assignments |
| --- | --- |
| `portable` | Inherit the parent model. No cross-family judge qualifies. |
| `native` | Choose strong and fast models and reasoning levels from the host catalog. |
| `agystack` | Add external panel seats to the native assignments. |

User settings live in `~/.lyrastack/config.json`. The project's `.lyrastack/config.json` overrides whole roles, including entire panel lists. Only user settings can define `providers`. Applying a preset replaces all ten roles at that scope. To change just one, [use a patch](./skills/setup-pstack/references/workflows.md).

Run these read-only checks in the plugin root.

```sh
node scripts/doctor.mjs
node scripts/routes.mjs preview --preset portable
node scripts/check-panel.mjs --role "arena runners" --project-root .
```

`--project-root .` also treats the current directory as the target project. An unset role returns `configured: false`. An empty panel returns `EMPTY_PANEL`. A filter that matches no seat returns `NO_MATCHING_PROVIDER`.

`--live` sends a synthetic test question and may incur charges. Check `answerStatus` for correctness and `modelEvidence` for identity. `pinned_only` records the request alone. A `mismatch` fails the check.

</details>

## Credits

Lauren Tan (poteto) published [pstack 0.15.51](https://github.com/cursor/plugins/tree/a19705b938adff9da71d626b13e8c7901370f8ef/pstack) in cursor/plugins. LyraStack builds on [rogilvy's Codex port](https://github.com/rogilvy/pstack-for-codex). We drew on agystack for role assignments and [Open Pstack](https://github.com/ericlitman/open-pstack) for external dispatch and run records. [Design references](./docs/lyrastack.md#设计取舍与复核) · [Upstream map](./compatibility/report.md)

The task picker and prompt preview draw on the [interactive prompt clinic at poteto.fyi](https://poteto.fyi/#prompt-clinic). The examples here use LyraStack commands for Codex.

[ZipZipPipe](https://github.com/lmy414/ai-chan-sheets#出处与授权) designed the white dragon, Kimi and Gemini. The day and night banners and the quick reference illustration draw on the [adult white dragon turnaround in model-muses](https://github.com/saya-ch/model-muses/blob/3d973cea6ec6221c7a65db366e46e8bec633b12f/原画/画廊/设定/gpt-white-dragon-adult.jpg) and [lmy414's expression sheet](https://github.com/lmy414/ai-chan-sheets/blob/43df3e7915423d8192678c9076ba55a64f80d0fa/设定图/02_GPT娘_白龙娘/便于查看/横版完整设定图_02_表情_查看用.jpg). We designed a new outfit, seated pose and observatory setting for LyraStack.

The avatars come from the [original comic](./assets/lyrastack-banner.jpg). [上善无形](https://github.com/EDMOK/blue-fish-archive#版权与来源) created the whale character 溟月. ZipZipPipe designed her DeepSeek maid outfit.

Thanks to [lmy414's character sheets](https://github.com/lmy414/ai-chan-sheets) and [EDMOK's Blue Fish Archive](https://github.com/EDMOK/blue-fish-archive) for documenting the sources. The character adaptations here and lmy414's [sheet additions](https://github.com/lmy414/ai-chan-sheets/blob/main/LICENSE) use [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/). Credit the creators, keep use noncommercial and share adaptations under the same terms. The artists retain the rights to their originals, including the [white dragon design](https://xn--pssy23gqgbz2d718b.com/works/gpt202610170004.html). This is an independent fan project.

## License

[MITNC-1.0 (MIT + NO CLAUDE)](./LICENSE-LYRASTACK) covers LyraStack as a whole. We retain pstack's [MIT notice](./LICENSE) and [attribution](./NOTICE) separately.

Licensees outside the exclusions in Section 2 may use, modify, distribute and sell the work. Keep the copyright notice, permission notice and Section 2 in copies or substantial portions. The license grants no rights to Anthropic, its affiliates or the agents and systems defined there, including Claude and Claude Code. Do not sublicense, transfer, sell or knowingly provide the work or its derivatives to excluded parties.

Independent users can choose their tools for their own non-Anthropic purposes. A tool choice grants Anthropic no rights.

<p align="center"><img src="./assets/lyra/terminal-star.svg" width="100%" alt=""></p>
