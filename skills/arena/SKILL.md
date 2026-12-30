---
name: arena
description: "Spawn N parallel candidates at the same task, pick a base, graft the strongest parts of the losers into it. Use for $arena, 'arena this', 'throw it in the arena', or when one attempt at a non-trivial artifact would lock in the wrong shape."
---

# Arena

Delegation and optional capabilities follow `../poteto-mode/references/codex-agent-runtime.md`.

Fan out N parallel attempts at the same task. Read every candidate end to end. Pick the strongest as the base. Graft the best ideas from the others into it. Verify the synthesized result.

## Start

Open a todolist with one entry per phase before launching anything. The arena runs autonomously and the list keeps phases from silently disappearing.

1. Frame
2. Fan out
3. Cross-judge
4. Pick
5. Graft
6. Verify

## Phase A: Frame

The N candidates will receive the same prompt, so the prompt is the contract. Get it right before spawning anything.

1. State the artifact each candidate is producing.
2. Derive the rubric. State what success looks like for *this* task, then turn it into 3-6 concrete gradeable criteria. Concrete: `Adds a --dry-run flag that skips writes`. Vague: `code is correct`. The rubric is the picker's tool in Phase D; candidates only see the task.
3. Resolve `arena runners` through the runtime contract unless the calling skill supplies its own runner role. Use one candidate per configured seat in order. With no configuration, try the judgment, instruction-following, fast and alternate-family judgment profiles where available. If fewer than two default seats are available, use independent inherited agents and disclose reduced diversity. Honor an explicit single seat. Never retry a rejected pair.
4. Assign output paths. Each candidate writes to its own location (a git worktree where possible, otherwise `arena-<slug>/candidate-<n>/` under the OS temporary directory). N candidates writing to the same path is shared mutable state and fails the **separate-before-serializing-shared-state** principle skill test.

## Phase B: Fan out

Dispatch isolated candidates concurrently within capacity. Give native agents the task, shared grounding, their output path and a request for the artifact and a short rationale. For authorized external seats, request the proposal and rationale as text. The parent saves each response to its own output path. Treat proposed code as untrusted until reviewed.

The rationale is mandatory. Without it, the parent cannot tell whether a candidate's structure is principled or accidental, which makes Phase E grafting unreliable. Each rationale names the alternatives the candidate considered and what it rejected.

If a candidate fails to produce output, proceed with N-1 and note the dropout in the synthesis record.

## Phase C: Cross-judge

After Phase B, resolve `arena cross-judge pool` separately. Choose one independent read-only judge in preference order. Require evidence that its family differs from the observed parent family. A requested profile is not evidence of the served family. `auto` and `inherit-parent` never qualify. Skip unknown families. If the parent family is unknown, say the family check could not run. If no eligible judge runs, skip this lane, report the gap and have the parent pick alone.

The judge sees the rubric and completed candidates by path label, scores each criterion, and recommends a base with rationale. It runs alongside the parent's reading, never while candidates are writing. Before counting its verdict, check the served model against the trusted family evidence. Reject conflicting reports. If the only evidence is a configured seat or launch argument, mark the judge unverified and have the parent decide alone.

## Phase D: Pick a base

Read every candidate end to end before picking. Skimming N candidates surfaces only the candidate whose surface looks most familiar.

Score each candidate against the rubric criterion by criterion, not on holistic feel. Compare against the cross-judge when that lane ran. Agreement on the base confirms the pick. Disagreement means one of you is biased or the rubric was ambiguous. Read both rationales before deciding.

Pick the base on which candidate a future maintainer can extend most easily without breaking invariants. Prefer the cleaner boundary or smaller surface area when two feel tied, per the Laziness Protocol.

Record the pick and the reason in a short synthesis note alongside the base artifact, including the cross-judge's verdict or why it was skipped.

## Phase E: Graft

Walk each losing candidate once more for what is worth porting into the base, usually one or two things per candidate, not most of it. Fold each graft in by hand, per the **redesign-from-first-principles** principle skill, so the result stays coherent under one mental model. Don't paste mechanically.

If the candidates converge on one shape, that is strong agreement. Note it and ship the consensus shape. No graft is needed. If they wildly diverge, Phase A was under-specified. Reframe and re-run rather than averaging the divergence.

## Phase F: Verify

Verify the synthesized artifact like any other output, per the **prove-it-works** principle skill. If verification finds a problem the arena missed, either Phase A was wrong (re-frame and re-run) or a candidate caught it and you missed the graft (go back to Phase E). Don't paper over it.

## Outputs

One synthesized artifact, with a short synthesis note alongside naming the base and why, the cross-judge's verdict or that Phase C skipped the judge, each graft with its source candidate, what was rejected and why, any convergence or dropouts, and the verification result.
