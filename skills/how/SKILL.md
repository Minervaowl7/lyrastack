---
name: how
description: "Use for \"how does X work\", code walkthroughs before changing something, and placement / ownership / layering questions (\"where should this live\", \"which package owns this\", \"is this the right layer\"). Explains subsystem architecture, runtime flow, onboarding mental models. Use $why for motivation."
---

# How

Work read-only under the [runtime contract](../poteto-mode/references/codex-agent-runtime.md). If the scope is ambiguous, state your interpretation and trace one representative case.

Follow the request or data from its entry point to the result. Identify the decisions that change the path and the owner of each piece of state. For placement questions, compare nearby callers and explain which boundary owns the change.

Explain the flow in your own words. Cite files and symbols. Separate behavior you observed at runtime from what you inferred by reading the code. If the user asked only for exploration, return the relevant locations and evidence.
