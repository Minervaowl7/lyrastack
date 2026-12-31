# Workflow setup

Use trusted installed scripts and temporary JSON outside the plugin and repository. Verify destinations. Reject redirected project settings and project-supplied model claims.

1. Run `node scripts/routes.mjs show --project-root <repo>` from the plugin root. Compare layers and confirm scope. User defaults live in `~/.lyrastack/config.json`. Project `.lyrastack/config.json` overrides whole roles. Without a target repository, configure only user settings.
2. Save output from `node "<plugin>/scripts/host-query.mjs" models --format routes` as the catalog. Choose **portable** for inheritance, **native** for strong and fast host models, or **agystack** to add [external panel seats](providers.md). For latest Astra and Sol, select the newest listed numeric versions. Pin the approved pairs.
3. Offer small, medium or large (default). These cap native efforts at medium, high or xhigh respectively. Standard seats step down once and fast seats twice, normally stopping at medium. Small fast seats use low when available. A fixed budget can fall to low if medium is unavailable. Check clamping warnings. Inherited and external seats keep their own settings.
4. Preview, then apply only approved settings. A preset replaces all ten roles at that scope. Patches preserve omitted roles and remove overrides set to null. Pass only config fields in a patch. Show effective roles, shadowed choices, warnings and paths afterward.

Use `hardest tasks` only when the user names it. Keep existing choices. Select `--budget unlimited` only on request. It allows persistent for `hillclimb` and `hardest tasks`, caps other native seats at ultra, and previews max as the ceiling without a catalog.

For an explicit effort, including an approved higher setting, use `--file` and omit `--budget`. Apply requires exact catalog matches. Offline previews mark pairs unverified. Use `--strict-catalog` to require verification.

User seats may include an explicit `service_tier` ID from `service_tiers` for CLI probes. A paid tier requires user approval. Project settings cannot select it. Supply verified model families via `--families <file>` and the observed parent family via `--family <family>`. Never infer families from names.

Single roles take `"inherit-parent"` or a `model` and `reasoning_effort` object. They are `feature, refactoring`, `bug-fix`, `perf-issue`, `hillclimb`, `judgment and prose`, `hardest tasks` and `swarm workers`. Panels take nonempty ordered lists and also accept provider IDs. They are `arena runners`, `arena cross-judge pool` and `interrogate reviewers`.

Reads ignore seven retired how, why, reflect and architect roles and list them in `deprecatedRoles`. The next apply removes retired roles only from the written layer, sets `defaultsVersion: 2` and preserves other settings.

Preview the same scope, patch and catalog you intend to apply. Preview defaults to user scope. Its `roles` field shows the patch. When a write removes roles or the patch names retired roles, check `scope`, `removedRoles`, `deprecatedRoles`, `resultingRoles` and `warnings`. Only `removedRoles` lists keys that disappear from that layer. The patch can also name a retired role absent from the layer. Omit preview metadata when preparing a patch.

```text
node scripts/routes.mjs preview --preset agystack --strong <id> --fast <id> --budget large --models <catalog>
node scripts/routes.mjs preview --scope user --file <patch.json> --models <catalog>
node scripts/routes.mjs apply --scope user --file <patch.json> --models <catalog>
node scripts/routes.mjs preview --scope project --project-root <repo> --file <patch.json> --models <catalog>
node scripts/routes.mjs apply --scope project --project-root <repo> --file <patch.json> --models <catalog>
```

```json
{"version":1,"roles":{"swarm workers":"inherit-parent","bug-fix":null,"interrogate reviewers":["inherit-parent","dsh-crew-x","kimi-code"]}}
```

## Panel checks

Run `node scripts/check-panel.mjs` to preview the configured reviewers. An explicit empty panel returns `EMPTY_PANEL`. If `--only` excludes every configured seat, the preview returns `NO_MATCHING_PROVIDER`. Both keep `configured: true`. Check the role and filter before changing a preset.

An authorized `--live` check grades a received answer as `ok` or `unexpected_answer` in `answerStatus`. A missing reply is `unavailable`. If the external CLI suppresses the answer after a model mismatch, the check records `withheld` and skips grading. The `model` field identifies the request. The `reportedModel` field records the provider's report. Both retain tags such as `org/foo:preview`. Treat `modelEvidence` as follows.

| Value | Evidence |
| --- | --- |
| `exact` | The two IDs match exactly. This is a provider report. |
| `mismatch` | The IDs differ. The check fails with `MODEL_MISMATCH` even if the answer is correct. |
| `pinned_only` | Only the requested ID is known. |
| `reported_only` | Only the reported ID is known. |
| `unknown` | There is no usable comparison or single ID. |

Changing a built-in provider's kind, binary or model clears its inherited family. Supply a verified `family` in user settings or a trusted `--families` map for cross-judging. Never infer a family or an alias from an ID.

Settings grant no dispatch authority. Follow the [runtime contract](../../poteto-mode/references/codex-agent-runtime.md).
