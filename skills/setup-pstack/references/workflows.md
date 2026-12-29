# Workflow setup

Use trusted installed scripts and temporary JSON outside the plugin and repository. Verify destinations. Reject redirected project settings and project-supplied model claims.

1. Run `node scripts/routes.mjs show --project-root <repo>` from the plugin root. Compare layers and confirm scope. User defaults live in `~/.lyrastack/config.json`. Project `.lyrastack/config.json` overrides whole roles. Without a target repository, configure only user settings.
2. Save output from `node "<plugin>/scripts/host-query.mjs" models --format routes` as the catalog. Choose **portable** for inheritance, **native** for strong and fast host models, or **agystack** to add [external panel seats](providers.md). For latest Astra and Sol, select the newest listed numeric versions. Pin the approved pairs.
3. Small, medium, large and unlimited target medium, high, xhigh and max. Standard tiers step down once and fast twice, flooring at medium except confirmed low for small fast. Review warnings when presets clamp to supported efforts. Explicit pairs require exact catalog matches on apply. Offline previews mark pairs unverified. Use `--strict-catalog` to require verification.
4. Preview, then apply only approved settings. A preset replaces all ten roles at that scope. Patches preserve omitted roles and remove overrides set to null. Pass only config fields in a patch. Show effective roles, shadowed choices, warnings and paths afterward.

Single roles take `"inherit-parent"` or a `model` and `reasoning_effort` object. They are `feature, refactoring`, `bug-fix`, `perf-issue`, `hillclimb`, `judgment and prose`, `hardest tasks` and `swarm workers`. Panels take nonempty ordered lists and also accept provider IDs. They are `arena runners`, `arena cross-judge pool` and `interrogate reviewers`.

Seven retired how, why, reflect and architect roles appear in `deprecatedRoles` with warnings. Reads ignore them. The next apply removes them only from the written layer, sets `defaultsVersion: 2` and preserves other settings.

```text
node scripts/routes.mjs preview --preset agystack --strong <id> --fast <id> --budget large --models <catalog>
node scripts/routes.mjs apply --scope user --file <patch.json> --models <catalog>
node scripts/routes.mjs apply --scope project --project-root <repo> --file <patch.json> --models <catalog>
```

```json
{"version":1,"roles":{"swarm workers":"inherit-parent","bug-fix":null,"interrogate reviewers":["inherit-parent","dsh-crew-x","kimi-code"]}}
```

Settings grant no dispatch authority. Follow the [runtime contract](../../poteto-mode/references/codex-agent-runtime.md).
