import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";
import { inspectHookTrust } from "../scripts/hook-trust.mjs";

const projectRoot = path.resolve("project");
const pluginRoot = path.resolve("安装 目录", "current");
const sourcePath = path.join(pluginRoot, "hooks/hooks.json");
const options = { projectRoot, pluginRoot };
const hooks = ["sessionStart", "stop", "sessionEnd", "subagentStart", "userPromptSubmit"].map(eventName => ({
  eventName, pluginId: "lyrastack@lyrastack-local", source: "plugin", sourcePath, enabled: true, trustStatus: "trusted",
}));
const submit = hooks.at(-1);
const entry = { cwd: projectRoot, errors: [], warnings: [], hooks };
const inspect = overrides => inspectHookTrust({ data: [{ ...entry, ...overrides }] }, options);

test("only the requested installation can satisfy all five events", () => {
  assert.equal(inspect({
    cwd: path.toNamespacedPath(projectRoot),
    hooks: hooks.map(hook => ({ ...hook, sourcePath: path.toNamespacedPath(sourcePath) })),
  }).status, "ok");
  const other = { ...submit, pluginId: "lyrastack@other", trustStatus: "untrusted" };
  assert.equal(inspect({ hooks: [other, ...hooks] }).status, "ok");
  for (const [changed, reason] of [
    [[], /missing/],
    [[{ pluginId: "lyrastack@other" }], /missing/],
    [[{}, {}], /duplicated/],
    [[{ eventName: "sessionEnd" }], /missing/],
    [[{ source: "user" }], /wrong source/],
    [[{ sourcePath: path.resolve(pluginRoot, "../old/hooks/hooks.json") }], /wrong source/],
    [[{ sourcePath: "hooks/hooks.json" }], /wrong source/],
    [[{ enabled: false }], /disabled/],
    [[{ trustStatus: "untrusted" }], /untrusted/],
    [[{ trustStatus: "private-message" }], /unknown/],
    [[{}, { eventName: "private-message" }], /unexpected/],
  ]) {
    const result = inspect({ hooks: [...hooks.slice(0, -1), ...changed.map(patch => ({ ...submit, ...patch }))] });
    assert.equal(result.status, "error");
    assert.match(result.detail, reason);
    assert.match(result.detail, /\/hooks/);
    assert.doesNotMatch(result.detail, /private-message/);
  }
});

test("failed, malformed or unrelated queries cannot certify trust or leak diagnostics", () => {
  for (const data of [null, [], [null], [entry, entry], [{ ...entry, cwd: path.resolve("other") }],
    [{ ...entry, errors: ["private-error"] }], [{ ...entry, hooks: null }]]) {
    const result = inspectHookTrust({ data }, options);
    assert.equal(result.status, "error");
    assert.doesNotMatch(result.detail, /private-error/);
  }
});
