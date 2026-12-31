### Pause safely

Follow the [runtime contract](../references/codex-agent-runtime.md). Pause on an explicit request. Before compaction or a long unattended run, checkpoint without stopping unless the user asked to pause.

1. Stop starting new work. Bring this task's writers to a safe boundary. Confirm they stopped and inspect partial outputs. Report any writer whose state remains uncertain.
2. Preserve the working tree and index, including other people's staged, untracked and ignored files. A pause grants no permission to commit, push or open a PR. If the user authorized a checkpoint commit, include only verified task-owned changes. When edits overlap or ownership is unclear, leave them in place.
3. Leave a resume note in a private temporary directory or link an existing work trail. Record intent, branch and head, changed paths, completed checks and gaps, outstanding work and the first step on resume. Omit secrets and unrelated content.

**Reply:** give the checkpoint location, what is on disk, what remains unsaved and the next action for [Session pickup](session-pickup.md).
