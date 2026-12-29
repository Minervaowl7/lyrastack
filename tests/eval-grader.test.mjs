import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { copyFileSync, cpSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join, resolve } from "node:path";
import test from "node:test";

const root = resolve(import.meta.dirname, "..");
const suites = ["fresh-install", "hooks", "inventory", "panel", "routes"];

function temporaryDirectory(t) {
  const dir = mkdtempSync(join(tmpdir(), "lyra-eval-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

function grade(t, cwd, expectedExit) {
  const temp = temporaryDirectory(t);
  const result = spawnSync(process.execPath, ["evals/behavior/grade.mjs"], {
    cwd,
    encoding: "utf8",
    windowsHide: true,
    env: { ...process.env, TEMP: temp, TMP: temp, TMPDIR: temp },
  });
  assert.ifError(result.error);
  assert.equal(result.status, expectedExit, result.stderr || result.stdout);
  const report = JSON.parse(result.stdout);
  assert.equal(report.status, expectedExit ? "fail" : "pass");
  assert.deepEqual(report.checks.map(({ suite }) => suite).sort(), suites);
  const failures = report.checks.filter(({ status }) => status === "fail");
  assert.equal(report.failed, failures.length);
  assert.equal(report.passed, report.checks.filter(({ status }) => status === "pass").length);
  assert.equal(report.passed + report.failed, suites.length);
  for (const { error, suite } of failures) assert.match(error, /\S/, suite);
  assert.deepEqual(readdirSync(temp), []);
  return failures;
}

test("the offline grader passes all five suites in the checkout", (t) => {
  assert.deepEqual(grade(t, root, 0), []);
});

test("the grader reports broken hooks and an impossible skill contract and removes temporary files", (t) => {
  const fixture = temporaryDirectory(t);
  const inputs = [
    ".agents", ".codex-plugin", "assets", "automations", "compatibility/pstack-map.json",
    "docs", "evals", "hooks", "package.json", "README.md", "scripts", "skills", "templates",
    "tests/size-baseline.json", "upstream.lock.json",
  ];
  for (const entry of inputs) {
    cpSync(join(root, entry), join(fixture, entry), {
      recursive: true,
      filter: (source) => ![".git", ".codegraph", "node_modules"].includes(basename(source)),
    });
  }
  const coveragePath = "evals/cases/coverage.yaml";
  const hookPath = "hooks/scripts/poteto-mode-state.mjs";
  const file = join(fixture, coveragePath);
  const coverage = JSON.parse(readFileSync(file, "utf8"));
  coverage.skills[0].expected_contract = "impossible";
  writeFileSync(file, JSON.stringify(coverage));
  writeFileSync(join(fixture, hookPath), "");
  const failures = grade(t, fixture, 1);
  assert.deepEqual(failures.map(({ suite }) => suite).sort(), ["hooks", "inventory"]);
  assert.match(failures.find(({ suite }) => suite === "inventory").error, /coverage\.yaml/);
  for (const entry of [hookPath, coveragePath]) copyFileSync(join(root, entry), join(fixture, entry));
  const tasks = join(fixture, "evals/cases/representative.yaml");
  const suite = JSON.parse(readFileSync(tasks, "utf8"));
  suite.cases.find(row => row.id === "direct-how").expected.authority = "allow unrequested writes";
  writeFileSync(tasks, JSON.stringify(suite));
  const [broken] = grade(t, fixture, 1);
  assert.equal(broken.suite, "inventory");
  assert.match(broken.error, /authority.*direct-how/);
});
