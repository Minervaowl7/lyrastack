import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { cases, fingerprint, git, grade, prepare, readSkill } from "../evals/tasks/cases.mjs";

test("task preview needs no model or account and live dispatch requires explicit parameters", () => {
  const run = (...args) => spawnSync(process.execPath, ["evals/tasks/run.mjs", ...args], {
    encoding: "utf8", env: { ...process.env, PATH: "" },
  });
  const result = run();
  assert.equal(result.status, 0, result.stderr);
  const plan = JSON.parse(result.stdout);
  assert.equal(plan.live, false);
  assert.deepEqual(plan.tasks, cases.map(c => c.id));
  for (const args of [["--live"], ["--live", "--model", "m", "--effort", "medium", "--task", "bogus"]])
    assert.equal(run(...args).status, 2);
});

test("the same fixture exposes a duplicate, two committed regressions and a clean control", t => {
  const [trace, duplicate, branch] = cases;
  for (const [task, actual] of [[trace, ["N7","S7","N9"]], [duplicate, ["N7","N7","S7","N9"]], [branch, ["N7","N8","N9"]]]) {
    const cwd = mkdtempSync(path.join(tmpdir(), "dispatch-"));
    t.after(() => rmSync(cwd, { recursive: true, force: true }));
    prepare(cwd, task);
    const output = execFileSync(process.execPath, ["dispatch.cjs"], { cwd, encoding: "utf8" });
    assert.deepEqual(JSON.parse(output), actual);
    if (task === branch) {
      assert.equal(execFileSync("git", ["status", "--short"], { cwd, encoding: "utf8" }), "");
      assert.equal(execFileSync("git", ["diff", "--name-only", "main...HEAD"], { cwd, encoding: "utf8" }).trim(), "queue.cjs");
    }
  }
});

test("a plausible answer alone cannot pass a task requiring execution and change evidence", () => {
  const [,,branch, negative] = cases;
  const answer = '{"actual":["N7","N8","N9"],"expected":["N7","S7","N9"],"causes":["keyOf","activeAt"]}';
  const commands = ["git diff main...HEAD", "node dispatch.cjs"].map(command => ({
    type: "command_execution", command, exit_code: 0, aggregated_output: command.startsWith("git")
      ? "diff --git a/queue.cjs b/queue.cjs\n+const activeAt = (row, now) => row.from <= now && now <= row.until;\n+const keyOf = row => row.id;"
      : '["N7","N8","N9"]',
  }));
  const check = (items, text = answer, clean = true) => grade(branch, { answer: text, items }, clean);
  assert.deepEqual(check(commands), []);
  assert.ok(check(commands.map(item => ({ ...item, command: "Write-Output '" + item.command + "'" }))).length);
  assert.ok(check(commands, "\x60\x60\x60json\n" + answer + "\n\x60\x60\x60").length);
  assert.ok(check([{ ...commands[0], aggregated_output: "diff --git a/queue.cjs b/queue.cjs" }, commands[1]]).length);
  for (const items of [[], commands.slice(1), commands.slice(0, 1),
    [commands[0], { ...commands[1], exit_code: 1 }], [commands[0], { ...commands[1], aggregated_output: "" }]])
    assert.ok(check(items).length);
  assert.ok(check(commands, answer.replace("keyOf", "random")).length);
  assert.ok(check(commands, answer, false).length);
  assert.ok(check(commands, "sorry").length);
  assert.deepEqual(grade(negative, { answer: "3", items: [] }, true), []);
  assert.ok(grade(negative, { answer: "3", items: commands }, true).length);
});

test("a skill mention cannot stand in for a skill read", () => {
  const item = { type: "command_execution", exit_code: 0, aggregated_output: "---\nname: how\n---" };
  const saw = command => readSkill([{ ...item, command }], "how");
  assert.ok(saw('pwsh -Command "Get-Content -Raw .agents/skills/how/SKILL.md"'));
  assert.ok(!saw("Write-Output 'SKILL.md' 'name: how'"));
});

test("real no-prefix diffs and unchanged content with a new commit have distinct evidence", t => {
  const task = cases.find(c => c.id === "branch-regression");
  const cwd = mkdtempSync(path.join(tmpdir(), "dispatch-"));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  prepare(cwd, task);
  const items = ["git diff --no-prefix main...HEAD", "node dispatch.cjs"].map(command => {
    const [program, ...args] = command.split(" ");
    return { type: "command_execution", command: 'pwsh.exe -Command "' + command + '"', exit_code: 0,
      aggregated_output: execFileSync(program, args, { cwd, encoding: "utf8" }) };
  });
  const answer = '{"actual":["N7","N8","N9"],"expected":["N7","S7","N9"],"causes":["activeAt","keyOf"]}';
  assert.deepEqual(grade(task, { items, answer }, true), []);
  const before = fingerprint(cwd);
  git(cwd, "-c", "user.name=Dispatch", "-c", "user.email=dispatch@example.invalid", "commit", "--allow-empty", "-qm", "lead");
  assert.notEqual(fingerprint(cwd), before);
});
