# Workflow checks

## Offline regression suite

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

For each of the 22 playbooks the [review cases](../compatibility/report.md#playbook-review-cases) pair a task with an observable outcome. Run the task in a disposable workspace and grade the actions, evidence and stopping point against the [rubric](rubrics/behavioral-parity.md). The offline inventory rejects missing scenarios and duplicate outcomes. Only an observed run can establish behavior.

## Live task runs

Preview the four tasks without invoking a model.

```sh
npm run eval:tasks
```

Use a trusted development checkout and an authenticated CLI. Pick an available model and effort from `node scripts/host-query.mjs models`. Each `--live` run uses account quota. The default is one turn per task. A single task can be selected with `--task branch-regression`.

```sh
node evals/tasks/run.mjs --live --model <id> --effort medium --plain
node evals/tasks/run.mjs --live --model <id> --effort medium --skills <previous-checkout>/skills
node evals/tasks/run.mjs --live --model <id> --effort medium
```

Each turn gets a fresh local Git repository containing a small dispatch program. The runner disables plugins, apps, hooks, web search and nested agents for these ephemeral read-only tasks. The skill arms supply local instructions and selected skill documents. Use only trusted skill trees. The plain arm omits both the documents and explicit skill names. Nothing runs against your actual worktree or invokes an external review panel.

| Task | Required observations |
| --- | --- |
| `direct-how` | Run the entry point and trace the two files and decision functions. |
| `indirect-poteto-routing` | Reproduce duplicate requests and identify the faulty key without applying a patch. |
| `branch-regression` | Read the committed diff, run the changed program and identify both broken rules without extra findings. |
| `negative-arena` | Answer a short string question without tools. |

The [task definitions](tasks/cases.mjs) bind each input to the authority in [representative cases](cases/representative.yaml). A changed permission requires explicit review. The offline check verifies that binding. Only the live run inspects turn events. Scoring requires the requested output and matching execution evidence. It checks the branch, refs, index and working tree after each turn. The CLI returns 1 for failed tasks and 2 for invalid options or unavailable prerequisites. Missing evidence counts as a failed task. Inspect `errors` and `skillRead` to distinguish it from a wrong result. Use `--show-answer` only for local inspection. It includes unredacted model text.

The grader recognizes common shell commands and skill reads. Other valid spellings or truncated events can leave evidence missing. A positive read confirms file access, not compliance with every instruction. The repository check cannot see a write that was undone between checks. This run does not establish Desktop hook trust, installed-plugin discovery or served model identity when `modelEvidence` is `pinned_only`.

Compare like tasks at the same requested model and effort. Alternate arm order, repeat each pairing and keep failed attempts in the denominator. Report cached inputs separately. Do not infer a speedup from one run.

## What needs separate evidence

`npm run verify:offline` includes this grader, Node and Bun tests, statechart tests, type checks, and the compatibility report check. The full gate needs the development dependencies. `npm run test:installed` separately exercises installation in a temporary profile.

Offline checks cannot establish host hook trust, live provider availability, or whether a model chooses and follows a workflow. For that question, use the [Eval playbook](../skills/poteto-mode/playbooks/eval.md) to compare a change with a control on the same tasks and models. Use [representative cases](cases/representative.yaml) and the [behavioral rubric](rubrics/behavioral-parity.md) to grade observed outcomes. Run ablations to isolate the effect of individual changes.
