import assert from "node:assert/strict";
import { test } from "node:test";
import { spawnSync } from "node:child_process";
import { writeFileSync, mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { tmpdir } from "node:os";
import { measure, native } from "../scripts/check-panel.mjs";

const script = fileURLToPath(new URL("../scripts/check-panel.mjs", import.meta.url));
test("default preview uses user seats without invoking tools or loading a project override", (t) => {
  const home = mkdtempSync(path.join(tmpdir(), "lyra-user-"));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  const project = path.join(home, "project");
  for (const [dir, id] of [
    [home, "agy-neon"],
    [project, "dsh-crew-x"],
  ]) {
    mkdirSync(path.join(dir, ".lyrastack"), { recursive: true });
    writeFileSync(
      path.join(dir, ".lyrastack/config.json"),
      JSON.stringify({ version: 1, roles: { "interrogate reviewers": [id] } }),
    );
  }
  const run = (...args) =>
    spawnSync(process.execPath, [script, ...args], {
      cwd: project,
      env: { ...process.env, HOME: home, USERPROFILE: home, PATH: "" },
      encoding: "utf8",
    });
  const result = run();
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout).seats, ["agy-neon"]);
  assert.equal(run("--only", "dsh-crew-x", "--live").status, 2);
});
test("receipt handles text decoration and never infers a served model", async () => {
  const row = await measure("kimi-code", async () => ({ model: "kimi-code/k3.1-pro", answer: "• [2, 5]\n" }));
  assert.equal(row.status, "ok");
  assert.equal(row.reportedModel, null);
  assert.ok(Number.isInteger(row.durationMs) && row.durationMs >= 0);
  assert.ok(!("answer" in row));
});
test("preserve explicit job evidence, distinguish wrong answers, redact private errors", async () => {
  const row = await measure("dsh-crew-x", async () => ({
    model: "requested",
    reportedModel: "served",
    hubBefore: "offline",
    hubAfter: "desktop",
    answer: "[2,6]",
  }));
  assert.equal(row.status, "unexpected_answer");
  assert.equal(row.reportedModel, "served");
  assert.equal(row.hubAfter, "desktop");
  const failed = await measure({ model: "known", reasoning_effort: "high" }, async () => {
    throw Error("private output");
  });
  assert.equal(failed.status, "error");
  assert.equal(failed.model, "known");
  assert.equal(failed.effort, "high");
  assert.ok(!JSON.stringify(failed).includes("private"));
});
test("a failed seat does not prevent another result", async () => {
  const rows = await Promise.all(
    ["agy-neon", "agy-helium"].map((id) =>
      measure(id, async () => (id === "agy-neon" ? { status: "error", code: "TIMEOUT" } : { answer: "[2,5]" })),
    ),
  );
  assert.equal(rows[0].code, "TIMEOUT");
  assert.equal(rows[1].status, "ok");
});

test("Crew summary must end with the standalone answer, not just mention the interval", async () => {
  const summary = "VERDICT: FAIL\nFINDINGS:\n- [high] check inline.js:1 against [2,5]";
  const check = async (answer) => (await measure("dsh-crew-x", async () => ({ answer }))).status;
  assert.equal(await check(summary + "\r\n\r\n[2, 5]\n"), "ok");
  assert.equal(await check(summary), "unexpected_answer");
  assert.equal(await check(summary + "\n[2,6]"), "unexpected_answer");
  assert.equal(await check("unrelated text\n[2,5]"), "unexpected_answer");
});

test("fresh preview, selected role and explicit project overrides", (t) => {
  const home = mkdtempSync(path.join(tmpdir(), "lyra-preview-"));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  const project = path.join(home, "project");
  mkdirSync(project);
  const run = (...args) => spawnSync(process.execPath, [script, ...args], {
    cwd: project,
    env: { ...process.env, HOME: home, USERPROFILE: home, PATH: "" }, encoding: "utf8",
  });
  function preview(...args) {
    const r = run(...args);
    assert.equal(r.status, 0, r.stderr);
    return JSON.parse(r.stdout);
  }
  const role = "arena runners";
  const empty = {
    live: false, configured: false, role: "interrogate reviewers", seats: [],
    nextStep: "Run $lyrastack:setup-pstack or node scripts/routes.mjs apply --scope user --preset portable",
  };
  assert.deepEqual(preview(), empty);
  for (const [root, roles] of [
    [home, { [role]: ["agy-neon"], "interrogate reviewers": [], "bug-fix": "inherit-parent" }],
    [project, { [role]: ["kimi-code"] }],
  ]) {
    mkdirSync(path.join(root, ".lyrastack"), { recursive: true });
    writeFileSync(path.join(root, ".lyrastack/config.json"), JSON.stringify({ version: 1, roles }));
  }
  assert.deepEqual(preview(), empty);
  assert.deepEqual(preview("--role", role), { live: false, configured: true, role, seats: ["agy-neon"] });
  assert.deepEqual(preview("--role", role, "--project-root", project).seats, ["kimi-code"]);
  assert.deepEqual(preview("--role", "bug-fix", "--project-root", project).seats, ["inherit-parent"]);
  assert.deepEqual(preview("--role", "arena cross-judge pool"), { ...empty, role: "arena cross-judge pool" });
  for (const args of [["--role", "bogus"], ["--role", "how explorer"], ["--project-root", "..\\repo"],
    ["--project-root", "../repo"], ["--only", ""]]) assert.equal(run(...args).status, 2);
  writeFileSync(path.join(home, ".lyrastack/config.json"),
    JSON.stringify({ version: 1, roles: { [role]: Array(17).fill("kimi-code") } }));
  assert.equal(run("--role", role).status, 2);
});

test("native probe keeps launcher arguments and requires a completed JSONL turn", async () => {
  const seat = { model: "test", reasoning_effort: "high" };
  const catalog = [{ model: "test", supportedReasoningEfforts: [{ reasoningEffort: "high" }] }];
  const probe = (type) => native({
    command: process.execPath,
    args: ["-e", 'process.stdin.resume();console.log("warning\\n\\n{invalid");' +
      'console.log(JSON.stringify({type:"item.completed",item:{type:"agent_message",text:"[2,5]"}}));' +
      'console.log(JSON.stringify({type:process.argv[1]}))', type],
  }, tmpdir(), seat, catalog);
  assert.deepEqual(await probe("turn.completed"), { answer: "[2,5]", reportedModel: null });
  for (const type of ["turn.failed", "turn.started"]) await assert.rejects(probe(type), { code: "NATIVE_FAILED" });
});
