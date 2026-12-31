### Opening a PR

Follow the [runtime contract](../references/codex-agent-runtime.md). Check the user's scope before committing, pushing or publishing. If the request ends at local work, return the diff and verification there.

1. **Size and stacks.** Start independent work in a separate worktree off trunk. Base dependent changes on the exact tip of the parent branch and target that branch. Isolate each writer. Preserve unrelated edits and unpublished commits. If the current worktree is shared or dirty, carry only the intended changes to a clean one.
2. **Prepare the diff.** Remove redundant guards, casts and wrappers before commit. Keep commits small, ordered and independently landable. Run `$no-comments` before review. Inspect the final diff and verify it at the head to publish.
3. **Brief the reviewer.** Use `$technical-writing` and `$unslop`. Title the PR `type(scope): subject`, naming the relevant symbol when useful. Keep the body under 40 lines. Use `## Why`, `## What changed`, `## Scope`, `## Tradeoffs`, `## Blast Radius` and `## Verification` in order. Omit empty sections, report actual checks and link long evidence.
4. **Publish within scope.** The parent checks the remote, base and head before writing. Use the supported PR tool with `draft: false` by default. Otherwise use `gh pr create` or `origin pr create --status open` when Origin resolves the repository. Honor explicit draft requests. Verify the resulting state, attach the PR through the available artifact tool and return its URL.

Opening a PR does not start [Babysit](babysit.md). An assigned Autopilot owner begins that work after the code-ready report.
