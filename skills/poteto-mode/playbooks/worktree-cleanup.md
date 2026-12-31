### Worktree and simulator cleanup

Follow the [runtime contract](../references/codex-agent-runtime.md). An audit is read-only. Remove only items covered by the user's explicit cleanup request.

1. Record free space and `git worktree list --porcelain -z`. With Bash run `PSTACK_SKIP_GITHUB=1 scripts/worktree-audit.sh` for a local inventory. Omit the flag for an authorized GitHub lookup. Merge data uses cached refs. Neither a bucket nor an absent PR proves a checkout is disposable.
2. Keep the main, current, locked, active and pinned worktrees. Check ownership and last use through supported project task history. Confirm the exact head is merged into current trunk and has no open PR. Keep anything uncertain, including missing paths, failed checks, stale evidence or unavailable task history.
3. Recheck the exact registered path, head and ownership immediately before removal. Run `git status --porcelain --untracked-files=normal --ignored --ignore-submodules=none` there. Keep any checkout with output or an error. Tracked, untracked and ignored files all count. `wip:N` counts status entries.
4. For each confirmed idle, clean and authorized path, run `git worktree remove -- <path>`. On refusal or leftover files, leave them intact and report why. Preserve branches and unrelated worktrees.
5. For separately authorized simulator cleanup, list devices and runtimes with `xcrun simctl`. Delete only confirmed unused items by exact ID. Leave caches and application data alone.

**Reply:** re-list the worktrees, compare free space and name what was removed or held, with reasons.
