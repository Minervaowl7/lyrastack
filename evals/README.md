# Offline behavioral checks

Run `npm run eval:offline` from the repository root with Node.js 22.18 or later and Git on `PATH`. The [grader](behavior/grade.mjs) uses Node built-ins and repository code. It needs no package installation, credentials, model, or network access.

For machine-readable output, run `node evals/behavior/grade.mjs`. It prints one JSON object. `passed` and `failed` count suites. Each entry in `checks` has a `suite`, a `status`, and an `error` on failure. The process exits 0 when all five suites pass and 1 if any fails. A failure stops that suite and leaves the other suites running.

| Suite | What a pass establishes |
| --- | --- |
| `hooks` | The manifest prompt, explicit invocation, and Chinese prefix persist activation. Prose and code examples stay inactive. The delegate recognizes a linked worktree and rejects an unrelated project. Opt-out, a missing receipt, and disabled hooks prevent further activation without the required authority. |
| `routes` | A 17-role configuration produces deprecation warnings. Offline resolution keeps an unverified seat. Strict resolution rejects missing or incompatible catalog evidence. A judge needs a known family distinct from the parent's. |
| `panel` | A local provider reads an unstaged edit and an untracked file in a temporary Git snapshot. Its edit leaves the source intact. A failing provider returns a diagnostic with the synthetic credential redacted. |
| `fresh-install` | With an empty home, the panel preview and JSON doctor exit successfully and point to setup. |
| `inventory` | All 61 explicit-only skills fit under `lyrastack:` without aliases. All 22 playbooks match the routing list. The compatibility map has no orphan skill files. Runtime files have no legacy slash commands. Skill Markdown meets the [byte limits](../tests/size-baseline.json). |

[Coverage](cases/coverage.yaml) uses the JSON subset of YAML. Each row declares its ID, source path, and `expected_contract`. For a skill, the expectation is the exact invocation token in its default prompt. For a playbook, it is the heading above its instructions. The grader compares both lists against the checkout, including the local `setup-benny` skill. Update the relevant expectation when a public contract changes.

## What needs separate evidence

`npm run verify:offline` includes this grader, Node and Bun tests, statechart tests, type checks, and the compatibility report check. The full gate needs the development dependencies. `npm run test:installed` separately exercises installation in a temporary profile.

Offline checks cannot establish host hook trust, live provider availability, or whether a model chooses and follows a workflow. For that question, use the [Eval playbook](../skills/poteto-mode/playbooks/eval.md) to compare a change with a control on the same tasks and models. Use [representative cases](cases/representative.yaml) and the [behavioral rubric](rubrics/behavioral-parity.md) to grade observed outcomes. Run ablations to isolate the effect of individual changes.
