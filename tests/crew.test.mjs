import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { realpathSync } from "node:fs";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { isNodeCommand } from "../scripts/crew.mjs";

test("Node commands must be literal node or absolute executable paths", () => {
  for (const command of ["node", "/usr/bin/node", "C:\\Program Files\\nodejs\\node.exe", "D:/Bin/NODE.EXE"])
    assert.equal(isNodeCommand(command), true, command);
  for (const command of [null, {}, "node.exe", "./node", "bin/node", "C:node.exe", "/usr/bin/notnode", "node -e"])
    assert.equal(isNodeCommand(command), false, String(command));
});

const script = fileURLToPath(new URL("../scripts/crew.mjs", import.meta.url));
const task = 'Review the diff. Report "unsafe" inputs and 证据.';
const flash = { provider: "first", model: "small" };
const pro = { provider: "second", model: "large" };
const config = {
  enabled: true,
  hub_reachable: true,
  default_tier: "flash",
  tier_policy: "auto",
  bindings: { flash, pro },
  allowed_bindings: [flash, pro],
};

function build(overrides = {}, input = {}, extra = []) {
  return spawnSync(process.execPath, [script, "--repo", process.cwd(), ...extra], {
    input: JSON.stringify({ task, config: { ...config, ...overrides }, ...input }),
    encoding: "utf8",
  });
}

test("Crew emits a one-shot, asynchronous read-only MCP call for the effective tier", () => {
  for (const [overrides, tier] of [
    [{}, "flash"],
    [{ default_tier: "pro" }, "pro"],
    [{ tier_policy: "pro-only" }, "pro"],
    [{ tier_policy: "flash-only", default_tier: "pro" }, "flash"],
  ]) {
    const result = build(overrides);
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(JSON.parse(result.stdout), {
      name: "dsh_swarm_worker",
      arguments: {
        cwd: realpathSync(process.cwd()),
        task,
        tier,
        permission: "read-only",
        allow_concurrent_cwd: true,
        wait: false,
        on_approval: "abort",
      },
    });
  }
});

test("Crew defers cold start to dispatch only for an explicitly enabled web-capable target", () => {
  const offline = { hub_reachable: false, hub_auto_start: true, hub_target: "auto" };
  for (const hub_target of ["auto", "web"]) {
    const result = build({ ...offline, hub_target });
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(JSON.parse(result.stdout), JSON.parse(build({}).stdout));
  }
  for (const option of [
    { enabled: false },
    { hub_target: "desktop" },
    { hub_target: "typo" },
    { hub_auto_start: false },
    { hub_auto_start: "true" },
    { hub_reachable: null },
    { allowed_bindings: [] },
  ])
    assert.equal(build({ ...offline, ...option }).status, 1);
});

test("Crew requires an enabled session and an explicitly allowed provider/model pair", () => {
  for (const override of [
    { enabled: false },
    { hub_reachable: false },
    { default_tier: "custom" },
    { tier_policy: "unknown" },
    { bindings: {} },
    { bindings: { flash: { provider: flash.provider, model: pro.model } } },
    { allowed_bindings: [], available_providers: [flash.provider] },
    { allowed_bindings: [flash], tier_policy: "pro-only" },
    { bindings: { flash: {} }, allowed_bindings: [{}] },
  ]) {
    const result = build(override);
    assert.equal(result.status, 1);
    assert.equal(result.stdout, "");
    assert.ok(!result.stderr.includes(task));
  }
});

test("Crew refuses dispatch overrides and empty tasks", () => {
  for (const result of [
    build({}, { task: " " }),
    build({}, { task: { worker: "agy" } }),
    build({}, { tier: "pro" }),
    build({}, { permission: "full-access" }),
    build({}, {}, ["--model", "unknown"]),
  ]) {
    assert.equal(result.status, 1);
    assert.equal(result.stdout, "");
  }
});
