# Design before implementation

Use design work when a change crosses boundaries or has several credible shapes. Skip it for a mechanical edit whose structure is already fixed.

When the user experience is uncertain, request small prototypes before a plan. Compare screenshots, recordings, command transcripts, or other real outputs. After the design is stable, make each plan step end with a check.

![Several robots draft separate bridge designs while a reviewer compares them.](./images/design.jpg)

## Settle boundaries with `$architect`

```text
$architect design the cancellation state and API before changing callers.
```

[`$architect`](../../skills/architect/SKILL.md) traces current callers and compares two designs for types, signatures, and module boundaries. It recommends the design with clear state ownership and fewer demands on callers. For a large or contested design, it uses [`$arena`](../../skills/arena/SKILL.md) when authorized. Otherwise it compares the designs locally and reports any missing independent review.

## Compare attempts with `$arena`

```text
$arena produce three parser designs from this brief. Keep each candidate isolated and judge them against migration cost and failure handling.
```

The candidates need independent output directories or worktrees. The parent reads them, selects a base, integrates useful parts, and verifies the result. If independent agents are unavailable, `$arena` declares a sequential fallback or returns partial coverage.

## Cover separate slices with `$swarm`

```text
$swarm check every package for direct calls to the legacy client. One read-only slice per package.
```

Use `$swarm` when the work divides by package, file set, test group, or another independent boundary. Do not use it to make several writers share one checkout.

## Review implemented behavior with `$interrogate`

```text
$interrogate review this branch for real bugs and regressions. Reproduce findings and independently rerun them. Do not change product code.
```

`$interrogate` asks reviewers for executable repros and has the parent independently rerun them before retaining findings. It explains discarded claims and reports blocked checks without calling them verified. For a design with no implementation, first use a spike or prototype to settle concrete uncertainties. Distinct model families are useful when observable, but installed model labels do not prove which model served a request. Reports mark unverified identity instead of claiming diversity.

For an external CLI branch review, follow the [provider instructions](../../skills/setup-pstack/references/providers.md). Sharing the full snapshot and patch requires authorization for both. Check the `branch-diff` receipt for the intended merge base, HEAD, and working changes. A `snapshot` receipt covers current files only.

For an unfamiliar package or interface, a short usage tutorial can be a design artifact. It exposes awkward call sites before implementation commits the repository to the shape.

Next: [Build and clean the change](./05-build-and-clean.md).
