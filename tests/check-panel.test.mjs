import assert from "node:assert/strict";
import { test } from "node:test";
import { spawnSync } from "node:child_process";
import { writeFileSync, mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { tmpdir } from "node:os";
import { measure } from "../scripts/check-panel.mjs";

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
