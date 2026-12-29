import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

test("the default release gate includes offline verification and the installed Codex smoke", async () => {
  const manifest = JSON.parse(await fs.readFile(path.join(root, "package.json"), "utf8"));
  assert.equal(manifest.scripts.test, "npm run verify:release");
  assert.equal(manifest.scripts.verify, "npm run verify:offline");
  assert.match(manifest.scripts["verify:release"], /npm run verify:offline/);
  assert.match(manifest.scripts["verify:release"], /npm run test:installed/);
  assert.equal(manifest.scripts["test:installed"], "node scripts/run-tests.mjs installed");
  const runner = await fs.readFile(path.join(root, "scripts/run-tests.mjs"), "utf8");
  assert.match(runner, /case "installed":[^;]*PSTACK_RUN_INSTALLED_SMOKE: "1"/);
  assert.match(manifest.scripts["verify:offline"], /npm run test:statechart/);
  assert.match(manifest.scripts["typecheck"], /skills\/statechart\/scripts run typecheck/);
  assert.doesNotMatch(manifest.scripts["test:bun"], /\borch\b/);
});
