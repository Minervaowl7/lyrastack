#!/usr/bin/env bash
# Read-only worktree audit. It reports local Git and GitHub evidence only.
# Codex task use must be checked through supported task APIs by the caller;
# absence of task history is UNKNOWN and never makes a worktree safe to delete.
#
# Usage: worktree-audit.sh [repo-path]   (defaults to the current repo)
set -euo pipefail
export GIT_OPTIONAL_LOCKS=0 GIT_NO_LAZY_FETCH=1

repo_arg="${1:-$(git rev-parse --show-toplevel 2>/dev/null || true)}"
if [ -z "$repo_arg" ]; then
	printf 'not in a git repo; pass a repo path\n' >&2
	exit 1
fi
repo=$(git -C "$repo_arg" rev-parse --show-toplevel 2>/dev/null) || {
	printf 'not a git repository: %s\n' "$repo_arg" >&2
	exit 1
}
repo=$(cd "$repo" && pwd -P)

default_ref=$(git -C "$repo" symbolic-ref --quiet refs/remotes/origin/HEAD 2>/dev/null || true)
if [ -z "$default_ref" ]; then
	for candidate in refs/remotes/origin/main refs/remotes/origin/master; do
		if git -C "$repo" show-ref --verify --quiet "$candidate"; then
			default_ref="$candidate"
			break
		fi
	done
fi
if [ -z "$default_ref" ]; then
	printf 'warn: no origin default branch; merged evidence is unknown\n' >&2
fi

prs=$(mktemp "${TMPDIR:-/tmp}/pstack-worktree-prs.XXXXXX")
trap 'rm -f -- "$prs"' EXIT
if [ "${PSTACK_SKIP_GITHUB:-0}" != "1" ] && command -v gh >/dev/null 2>&1; then
	(cd "$repo" && gh pr list --author "@me" --state all --limit 1000 \
		--json number,state,headRefName) > "$prs" 2>/dev/null || printf '[]\n' > "$prs"
else
	printf '[]\n' > "$prs"
fi

now=$(date +%s)
printf "SIZE\tAGE\tMERGED\tDIRTY\tREMOTE\tPR\tLAST_TASK_USE\tBUCKET\tWORKTREE\n"

main_wt=
git -C "$repo" worktree list --porcelain -z | while IFS= read -r -d '' field; do
	case "$field" in
		"worktree "*) wt=${field#worktree }; locked=no; main_wt=${main_wt:-$wt}; continue ;;
		locked|locked\ *) locked=yes; continue ;;
		"") ;;
		*) continue ;;
	esac
	[ "$wt" = "$main_wt" ] && continue
	if [[ "$wt" == *[[:cntrl:]]* ]]; then
		printf 'warn: hold worktree with an unprintable path: %q\n' "$wt" >&2
		continue
	fi

	size=$(du -sh "$wt" 2>/dev/null | awk '{print $1}' || true)
	[ -n "$size" ] || size="?"
	head=$(git -C "$wt" rev-parse HEAD 2>/dev/null || true)
	head_ts=$(git -C "$wt" log -1 --format='%ct' HEAD 2>/dev/null || printf '0')
	if [ "$head_ts" -gt 0 ] 2>/dev/null; then age="$(( (now - head_ts) / 86400 ))d"; else age="?"; fi

	merged=unknown
	if [ -n "$default_ref" ] && [ -n "$head" ]; then
		if git -C "$repo" merge-base --is-ancestor "$head" "$default_ref" 2>/dev/null; then
			merged=YES
		elif [ "$?" -eq 1 ]; then
			merged=no
		fi
	fi

	dirty=unknown
	if [ -f "$wt/.git" ] && [ ! -L "$wt" ] && [ ! -L "$wt/.git" ] &&
		porcelain=$(git -C "$wt" status --porcelain --untracked-files=normal --ignored --ignore-submodules=none 2>&1); then
		if [ -n "$porcelain" ]; then
			dirty="wip:$(printf '%s\n' "$porcelain" | grep -c .)"
		else
			dirty=clean
		fi
	fi

	branch=$(git -C "$wt" symbolic-ref --quiet --short HEAD 2>/dev/null || true)
	if [ -z "$branch" ]; then
		remote=detached
	elif git -C "$repo" show-ref --verify --quiet "refs/remotes/origin/$branch"; then
		if [ "$(git -C "$wt" rev-parse "origin/$branch" 2>/dev/null || true)" = "$head" ]; then
			remote=pushed
		else
			remote="ahead$(git -C "$wt" rev-list --count "origin/$branch..HEAD" 2>/dev/null || printf '?')"
		fi
	else
		remote=no-remote
	fi

	pr="-"
	if [ -n "$branch" ] && command -v jq >/dev/null 2>&1; then
		pr=$(jq -r --arg b "$branch" '.[] | select(.headRefName==$b) | "#\(.number)/\(.state)"' "$prs" 2>/dev/null | head -1)
		[ -n "$pr" ] || pr="-"
	fi

	last_task_use=unknown
	if [ "$locked" = yes ]; then bucket=hold-locked
	elif [ "$wt" -ef "$repo" ]; then bucket=hold-current
	elif [[ "$dirty" == wip:* ]]; then bucket=hold-wip
	elif [[ "$pr" == *OPEN* ]]; then bucket=hold-open-pr
	elif [ "$dirty" != clean ] || [ "$merged" = unknown ]; then bucket=hold-unknown
	elif [ "$merged" != YES ]; then bucket=hold-unmerged
	else bucket=needs-task-check
	fi

	printf "%s\t%s\t%s\t%s\t%s\t%s\t%s\t%s\t%s\n" \
		"$size" "$age" "$merged" "$dirty" "$remote" "$pr" \
		"$last_task_use" "$bucket" "$wt"
done | sort -t$'\t' -k1,1 -rh
