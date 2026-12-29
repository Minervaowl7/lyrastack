import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";

import { listSkillFiles } from "../scripts/generate-compatibility-report.mjs";
import { isRetiredWorkflowRole } from "../scripts/routes.mjs";

const root = path.resolve(import.meta.dirname, "..");

function retiredRoles(file, source) {
  const found = [];
  for (const line of source.split("\n")) {
    if (file === "skills/setup-pstack/references/workflows.md" && /\b(retired|deprecated)\b/iu.test(line)) continue;
    for (const [, role] of line.matchAll(/`([^`]+)`/gu)) {
      if (isRetiredWorkflowRole(role)) found.push(role);
    }
  }
  return found;
}

test("role checks distinguish requests from migration notes and unrelated terms", () => {
  assert.deepEqual(retiredRoles("skills/how/SKILL.md", "Resolve `how explorer` and `how explainer`."),
    ["how explorer", "how explainer"]);
  assert.deepEqual(retiredRoles("skills/arena/SKILL.md", "Resolve `base` before `arena runners`."), []);
  assert.deepEqual(retiredRoles("skills/setup-pstack/references/workflows.md",
    "Ignore the retired `architect runners` role."), []);
});

test("skills and playbooks do not request retired workflow roles", async () => {
  for (const file of await listSkillFiles(root)) {
    if (!file.endsWith(".md")) continue;
    const source = await readFile(path.join(root, file), "utf8");
    assert.deepEqual(retiredRoles(file, source), [], file);
  }
});

test("ordinary playbooks trace code without requiring a separate walkthrough", async () => {
  for (const name of ["investigation", "bug-fix", "feature", "refactoring", "perf-issue", "hillclimb"]) {
    const source = await readFile(path.join(root, "skills/poteto-mode/playbooks", name + ".md"), "utf8");
    assert.doesNotMatch(source, /`\$?how`|\*\*how\*\*|architect1|\*\*Comments\*\*/u, name);
  }
});
