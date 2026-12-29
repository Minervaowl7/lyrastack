---
name: interrogate
description: "Use for \"interrogate\", \"adversarial review\", \"multi-model review\", \"challenge this\", \"stress test this code\", \"find blind spots\", or \"tear this apart\". Adversaries try to break a change or design, and only findings proven by a run survive."
---

# Interrogate

Delegation and optional capabilities follow `../poteto-mode/references/codex-agent-runtime.md`.

Adversaries try to break a change or a design. A finding survives only when a run proves it. Report the findings. Do not apply fixes.

## Frame

The scope is what the user names. Otherwise it is the branch diff from its merge base with the base branch, through the working tree. State the intent with the **in-your-own-words** skill, from the user's message, the commits, and the PR description. Ask the user when the intent is unclear.

## Fan out

Run Arena Phase A steps 3 and 4 and Phase B with `interrogate reviewers` as the runner role in place of `arena runners`. For native reviewers, copy the scope's uncommitted changes, including relevant untracked files, into each isolated worktree without changing the source checkout. Each may write only repros in its own worktree. Give native reviewers the scope, intent and this brief.

> Break this change. Prove each finding with a run against the real code, such as a failing test, a repro script, or command output that shows the wrong behavior. For a design or plan, run a prototype or probe the current tree. Keep repros in your own worktree. Report each finding with a title, the exact command, the output it printed, and the output the intent requires. Leave out anything you did not run. That covers style, naming, structure, and risks that need a future change to matter. No findings is a valid result.

Ask authorized external reviewers for a proposed repro and expected failure as text. Share only authorized evidence. If they cannot see the scoped diff, report the missing coverage. The parent inspects the proposal and runs safe repros independently in isolation before counting any finding.

For CLI branch reviews, follow [the provider instructions](../setup-pstack/references/providers.md). Use `--base <approved local revision> --receipt` only when the full snapshot and patch are authorized. Add `--committed-only` for a committed-only scope. Check the `branch-diff` receipt against the intended HEAD, merge base and working changes. Report skipped files, binary patch gaps and scope errors. A `snapshot` receipt covers current files only.

If subagents or safe writable isolation are unavailable, use `sequential-parent` in a separate output directory or worktree. If a real run cannot be made within authority, report a coverage gap, never a verified finding. Never run a destructive repro or transmit data outside the authorized scope merely to prove a finding.

## Verify

Verify each finding per arena Phase F by rerunning its command. Keep a finding when the output shows the failure and the failure breaks the intent. Drop the rest. Merge findings that share a root cause.

Skip arena Phases C, D, and E. Adversaries find different failures, so the verdict keeps every verified finding, not one adversary's list.

## Output

- **Intent**: the restatement.
- **Findings**: for each verified finding, the command, its output, how it breaks the intent, and the adversaries that found it. Say "no verified findings" when none survive.
- **Dropped**: for each adversary, the count of dropped findings and why.

Also report reviewer lanes, requested versus observed model evidence, dropouts, and verification gaps. A child report is evidence, not proof until the parent reruns it.
