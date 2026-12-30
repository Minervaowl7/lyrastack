import assert from "node:assert/strict";
import { test } from "node:test";
import { spawnSync } from "node:child_process";
import { chmodSync, writeFileSync, mkdirSync, mkdtempSync, rmSync } from "node:fs";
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
  assert.deepEqual(JSON.parse(run("--only", "dsh-crew-x").stdout), {
    live: false, configured: true, role: "interrogate reviewers", seats: [], reason: "NO_MATCHING_PROVIDER",
  });
  assert.equal(run("--only", "dsh-crew-x", "--live").status, 2);
});
test("receipt handles text decoration and never infers a served model", async () => {
  const row = await measure("kimi-code", async () => ({ model: "kimi-code/k3.1-pro", answer: "• [2, 5]\n" }));
  assert.equal(row.status, "ok");
  assert.equal(row.reportedModel, null);
  assert.equal(row.modelEvidence, "pinned_only");
  assert.ok(Number.isInteger(row.durationMs) && row.durationMs >= 0);
  assert.ok(!("answer" in row));
});
test("answer correctness and provider model evidence are independent", async () => {
  const seat = { model: "org/requested", reasoning_effort: "high" };
  for (const reportedModel of ["org/other", "requested", "org/Requested", "private text\n"]) {
    const row = await measure(seat, async () => ({ model: reportedModel, reportedModel, answer: "[2,5]" }));
    assert.equal(row.status, "error");
    assert.equal(row.code, "MODEL_MISMATCH");
    assert.equal(row.answerStatus, "ok");
    assert.equal(row.modelEvidence, "mismatch");
    assert.equal(row.model, seat.model);
    assert.equal(row.reportedModel, reportedModel.includes("private") ? null : reportedModel);
  }
  for (const [model, reportedModel, evidence] of [
    ["requested", "requested", "exact"],
    ["requested", null, "pinned_only"],
    [null, "served", "reported_only"],
    [null, null, "unknown"],
  ]) {
    const row = await measure("dsh-crew-x", async () => ({ model, reportedModel, answer: "[2,5]" }));
    assert.equal(row.status, "ok");
    assert.equal(row.modelEvidence, evidence);
    assert.equal(row.model, model);
    assert.equal(row.reportedModel, reportedModel);
  }
});
test("tagged model receipts preserve exact IDs and withhold the CLI answer on mismatch", async () => {
  const model = "org/foo:preview";
  const reportedModel = "org/foo:2.1.0-rc.1+build";
  const cli = await measure("agy-neon", async () => ({
    status: "error", code: "MODEL_MISMATCH", model, reportedModel, answer: null, diagnostic: "private",
  }));
  assert.equal(cli.status, "error");
  assert.equal(cli.code, "MODEL_MISMATCH");
  assert.equal(cli.answerStatus, "withheld");
  assert.equal(cli.modelEvidence, "mismatch");
  assert.equal(cli.model, model);
  assert.equal(cli.reportedModel, reportedModel);
  assert.ok(!("answer" in cli) && !("diagnostic" in cli));
  const native = await measure({ model }, async () => ({ reportedModel, answer: "[2,5]" }));
  assert.equal(native.status, "error");
  assert.equal(native.answerStatus, "ok");
  assert.equal(native.modelEvidence, "mismatch");
  assert.equal(native.reportedModel, reportedModel);
  const failed = await measure("agy-neon", async () => ({ status: "error", code: "TIMEOUT" }));
  assert.equal(failed.answerStatus, "unavailable");
});

test("receipts preserve model tags without exposing paths, URLs or credential-shaped IDs", async () => {
  for (const model of ["org/foo:preview", "foo:8b", "vendor/model:v2.3-rc.1+build"]) {
    const row = await measure({ model }, async () => ({ reportedModel: model, answer: "[2,5]" }));
    assert.equal(row.model, model);
    assert.equal(row.reportedModel, model);
    assert.equal(row.modelEvidence, "exact");
  }
  for (const model of [
    "C:/private", "C:\\private", "/private/foo", "../private", "org/foo:../private",
    "https://example.invalid", "file:private", "Authorization:private", "token:private", "api-key:placeholder",
    "sk-placeholder-token", "org/ghp_placeholder", "org/foo:github_pat_placeholder", "org/foo:tag\nsecret",
  ]) {
    const row = await measure({ model }, async () => ({ reportedModel: model, answer: "[2,5]" }));
    assert.equal(row.model, null);
    assert.equal(row.reportedModel, null);
    assert.equal(row.modelEvidence, "unknown");
    assert.ok(!JSON.stringify(row).includes(model));
  }
});

test("preserve explicit job evidence, distinguish wrong answers, redact private errors", async () => {
  const row = await measure("dsh-crew-x", async () => ({
    model: "requested",
    reportedModel: "served",
    hubBefore: "offline",
    hubAfter: "desktop",
    answer: "[2,6]",
  }));
  assert.equal(row.status, "error");
  assert.equal(row.code, "MODEL_MISMATCH");
  assert.equal(row.answerStatus, "unexpected_answer");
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
  assert.deepEqual(preview(), {
    live: false, configured: true, role: "interrogate reviewers", seats: [], reason: "EMPTY_PANEL",
  });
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
    args: ["-e", 'if(!process.argv.includes("--output-schema"))process.exit(1);process.stdin.resume();console.log("warning\\n\\n{invalid");' +
      'console.log(JSON.stringify({type:"item.completed",item:{type:"agent_message",text:JSON.stringify({inputs:[2,5]})}}));' +
      'console.log(JSON.stringify({type:process.argv[1]}))', type],
  }, tmpdir(), seat, catalog);
  assert.deepEqual(await probe("turn.completed"), { answer: "[2,5]", reportedModel: null });
  for (const type of ["turn.failed", "turn.started"]) await assert.rejects(probe(type), { code: "NATIVE_FAILED" });
});

test("native probe rejects answers and model evidence from different turns", async () => {
  const answer = { type: "item.completed", item: { type: "agent_message", text: JSON.stringify({inputs:[2,5]}) } };
  const done = { type: "turn.completed", model: "target" };
  const seat = { model: "target", reasoning_effort: "high" };
  const catalog = [{ slug: "target", reasoning_efforts: ["high"] }];
  for (const row of [[done, answer], [answer, { ...done, model: "other" }, done],
    [answer, { type: "turn.started" }, done],
    [{ type: "item.started", item: { type: "command_execution", id: "unfinished" } }, answer, done]]) {
    const probe = native({
      command: process.execPath,
      args: ["-e", "process.stdin.resume();console.log(process.argv[1])", row.map(e => JSON.stringify(e)).join("\n")],
    }, tmpdir(), seat, catalog);
    await assert.rejects(probe, { code: "NATIVE_FAILED" });
  }
});

test("live probe uses later catalog pages and fails a wrong served model even with the right answer", (t) => {
  const home = mkdtempSync(path.join(tmpdir(), "lyra-host-"));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  mkdirSync(path.join(home, ".lyrastack"));
  const seat = { model: "second", reasoning_effort: "high" };
  writeFileSync(path.join(home, ".lyrastack/config.json"), JSON.stringify({
    version: 1, roles: { "interrogate reviewers": [seat] },
  }));
  const host = path.join(home, "host.mjs");
  writeFileSync(host, [
    "#!/usr/bin/env node",
    'import { createInterface } from "node:readline";',
    'if (process.argv[2] === "exec") {',
    '  process.stdin.resume();',
    '  console.log(JSON.stringify({ type: "item.completed", item: { type: "agent_message", text: JSON.stringify({inputs:[2,5]}) } }));',
    '  console.log(JSON.stringify({ type: "turn.completed", model: "different" }));',
    '} else for await (const line of createInterface({ input: process.stdin })) {',
    '  const { id, method, params } = JSON.parse(line);',
    '  if (!id) continue;',
    '  const result = method === "initialize" ? {} : params.cursor === "next"',
    '    ? { data: [{ slug: "second", reasoning_efforts: ["high"] }] } : { data: [], nextCursor: "next" };',
    '  console.log(JSON.stringify({ id, result }));',
    '}',
  ].join("\n"));
  chmodSync(host, 0o755);
  const bin = process.platform === "win32" ? path.join(home, "host.cmd") : host;
  if (bin !== host) writeFileSync(bin, 'node "%dp0%\\host.mjs" %*');
  const r = spawnSync(process.execPath, [script, "--live", "--codex", bin], {
    cwd: home, env: { ...process.env, HOME: home, USERPROFILE: home }, encoding: "utf8",
  });
  assert.equal(r.status, 1, r.stderr);
  const { passed, results: [row] } = JSON.parse(r.stdout);
  assert.equal(passed, 0);
  assert.equal(row.code, "MODEL_MISMATCH");
  assert.equal(row.model, seat.model);
  assert.equal(row.reportedModel, "different");
  assert.equal(row.answerStatus, "ok");
  assert.equal(row.modelEvidence, "mismatch");
});
