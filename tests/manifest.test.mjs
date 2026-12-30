import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import { validateHooks, validateManifest, validateMarketplace, validatePlugin, validateResources } from "../scripts/validate-plugin.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

test("Codex manifest and repo marketplace expose the root plugin", async () => {
  const manifest = JSON.parse(await fs.readFile(path.join(root, ".codex-plugin/plugin.json"), "utf8"));
  const marketplace = JSON.parse(await fs.readFile(path.join(root, ".agents/plugins/marketplace.json"), "utf8"));

  assert.deepEqual(await validateManifest(root, manifest), []);
  assert.deepEqual(await validateMarketplace(root, marketplace), []);
  assert.equal(manifest.name, "lyrastack");
  assert.equal(manifest.skills, "./skills/");
  assert.equal(marketplace.plugins[0].source.path, "./");
  await assert.rejects(fs.stat(path.join(root, ".cursor-plugin/plugin.json")), { code: "ENOENT" });
});

test("manifest validation rejects unsupported fields and unsafe paths", async (context) => {
  const temporary = await fs.mkdtemp(path.join(os.tmpdir(), "pstack-manifest-test-"));
  context.after(() => fs.rm(temporary, { recursive: true, force: true }));
  await fs.mkdir(path.join(temporary, "skills"));

  const errors = await validateManifest(temporary, {
    name: "lyrastack",
    version: "0.5.0",
    description: "test",
    skills: "../skills",
    agents: "./agents/",
  });
  assert.match(errors.join("\n"), /unsupported manifest field: agents/);
  assert.match(errors.join("\n"), /skills path must be \.\/skills\//);
});

test("hooks require command arrays, valid timeouts and real scripts under the plugin", async (t) => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "lyra-hooks-"));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  await fs.mkdir(path.join(dir, "hooks"));
  const file = path.join(dir, "hooks/hooks.json");
  await fs.writeFile(file, "{");
  assert.match((await validateHooks(dir)).join(), /hooks.json/);
  const hook = { type: "command", command: 'node "$PLUGIN_ROOT/hooks/test file.mjs"', timeout: 1 };
  const config = (value) => ({ hooks: { SessionStart: [{ hooks: [value] }] } });
  async function validate(data) {
    await fs.writeFile(file, JSON.stringify(data));
    return validateHooks(dir);
  }
  await fs.writeFile(path.join(dir, "hooks/test file.mjs"), "");
  assert.deepEqual(await validate(config(hook)), []);
  assert.match(
    (await validate({ hooks: { SessionEnd: [{ hooks: [{ ...hook, timeout: 4 }] }] } })).join(),
    /SessionEnd.*3s/,
  );
  for (const malformed of [{}, { hooks: [] }, { hooks: { SessionStart: [{}] } },
    ...[{ type: "other" }, { command: " " }, { commandWindows: 1 }, { timeout: 0 }, { timeout: "1" }]
      .map((patch) => config({ ...hook, ...patch }))]) assert.ok((await validate(malformed)).length);
  const errors = await validate(config({
    ...hook, command: "node $PLUGIN_ROOT/missing.js && node $PLUGIN_ROOT/../outside.js",
    commandWindows: 'node "$env:PLUGIN_ROOT\\hooks\\missing.mjs"',
  }));
  assert.match(errors.join(), /missing\.js/);
  assert.match(errors.join(), /escapes/);
  assert.match(errors.join(), /missing\.mjs/);
});

test("resource checks ignore both fence styles and still find real links", async (t) => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "lyra-fences-"));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  const skillPath = path.join(dir, "SKILL.md");
  await fs.writeFile(skillPath, [
    "```md", "[sample](example.md)", "```", "~~~", "[more](missing.md)", "~~~", "[real](broken.md)",
  ].join("\r\n"));
  assert.deepEqual(await validateResources(dir, [{ name: "test", skillPath }]),
    ["test: missing resource broken.md from SKILL.md"]);
});

test("manifest and optional package must use the same LyraStack license", async (t) => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "lyra-license-"));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  const manifest = JSON.parse(await fs.readFile(path.join(root, ".codex-plugin/plugin.json")));
  assert.match((await validateManifest(root, { ...manifest, license: "MIT" })).join(), /license/);
  for (const name of [".codex-plugin", ".agents/plugins", "hooks"])
    await fs.cp(path.join(root, name), path.join(dir, name), { recursive: true });
  await fs.writeFile(path.join(dir, "package.json"), '{"license":"MIT"}');
  const report = await validatePlugin(dir, { probeBun: false });
  assert.match(report.errors.join(), /package.json license/);
});

test("plugin scans ignore repository suppression rules", async () => {
  const workflow = await fs.readFile(path.join(root, ".github/workflows/plugin-scan.yml"), "utf8");
  assert.match(workflow, /trust_repository_policy: "false"/);
  assert.doesNotMatch(workflow, /^\s*baseline:/m);
  await assert.rejects(fs.stat(path.join(root, "scanner-baseline.txt")), { code: "ENOENT" });
});
