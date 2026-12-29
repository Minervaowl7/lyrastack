# Understand the code before changing it

The [investigation playbook](../../skills/poteto-mode/playbooks/investigation.md) traces behavior directly. Ask for a separate walkthrough when you need one.

For a read-only investigation, state `Do not change code.` Ask for known facts, used evidence, and ranked hypotheses. This keeps an investigation separate from an unapproved fix.

![A robot traces a system diagram and source history before touching the code.](./images/understanding.jpg)

## Trace current behavior with `$how`

```text
$how how does cancellation move from the API handler to the worker?
```

[`$how`](../../skills/how/SKILL.md) follows one request through the code and identifies who owns the state at each step. It cites files and symbols and separates observed behavior from inferences. You can also ask where a change belongs.

## Reconstruct decisions with `$why`

```text
$why why is this retry limit three instead of five?
```

[`$why`](../../skills/why/SKILL.md) checks the commits and pull request discussions that introduced or changed the behavior. It cites the authors' reasons, labels inferences, and tells you what the record leaves unanswered.

## Build a teaching path with `$teach`

```text
$teach explain the queue from request to durable write.
```

[`$teach`](../../skills/teach/SKILL.md) explains the parts of the code and its history that answer your question. It starts with the main point and adds detail as you ask.

## Rebuild recent context with `$recall`

```text
$recall catch me up on the export retry work from the last seven days.
```

`$recall` uses supported Codex task APIs within the active project. It checks the resulting history against current branches, files, issues, and pull requests. If task history is unavailable, it falls back to git and a user-supplied handoff digest. It never scrapes a private host store.

To resume one known prior task, use the [session pickup playbook](../../skills/poteto-mode/playbooks/session-pickup.md). It treats old notes as evidence and verifies them against the current tree.

When you provide a long issue report or task transcript, ask the agent to restate the underlying problem in plain language. Correct the restatement before implementation if it changes the goal.

Next: [Design the change](./04-design.md).
