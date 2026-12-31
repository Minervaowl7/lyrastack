### Multi-phase or multi-PR plan

**Deliver the plan. Do not implement.** Follow the [runtime contract](../references/codex-agent-runtime.md). Planning grants no permission to start workers for implementation, schedule audits or publish changes.

1. Skip the plan for an obvious change to one or two files. Explain why and stop.
2. Settle technical questions with a small, authorized experiment per [Prototype](prototype.md). Ask only about product or preference choices a run cannot settle.
3. Write the plan in the repository's plan directory or the user's chosen location. Lead with the outcome, PRs in landing order and their dependencies. Branch independent work from trunk. Give each PR one verifiable change and a checklist of prerequisites, files it may touch, expected behavior and evidence.
4. Require unit, live, and performance checks for each PR. Name the unit test. For each behavior at risk, give a scenario on the real surface, a driver and an observable pass condition. Record missing capabilities as gaps. Name the performance metric, probe, trunk baseline to measure first and failure threshold. An interaction change needs the operator's review before merge.
5. Return the plan path, dependencies, review gates and what remains unproven. Stop. Execution needs the operator's explicit go.
