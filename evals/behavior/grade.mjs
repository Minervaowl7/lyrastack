#!/usr/bin/env node

import assert from "node:assert/strict";
import { execFile, execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { listSkillFiles, validateCompatibility } from "../../scripts/generate-compatibility-report.mjs";
import { listSkillRecords, validatePlugin } from "../../scripts/validate-plugin.mjs";

const root = path.resolve(import.meta.dirname, "../..");
const read = (file) => readFileSync(path.join(root, file), "utf8");
const json = (file) => JSON.parse(read(file));

function fixture(dir) {
  const home = path.join(dir, "home");
  const repo = path.join(dir, "repo");
  mkdirSync(home);
  mkdirSync(repo);
  const env = {
    HOME: home, USERPROFILE: home, TMPDIR: dir, TMP: dir, TEMP: dir,
    PATH: process.env.PATH, SystemRoot: process.env.SystemRoot, ComSpec: process.env.ComSpec,
    GIT_CONFIG_NOSYSTEM: "1", GIT_CONFIG_GLOBAL: path.join(dir, "no-config"), GIT_ALLOW_PROTOCOL: "file",
    PLUGIN_DATA: path.join(dir, "data"), PLUGIN_ROOT: root,
  };
  function config(value) {
    mkdirSync(path.join(home, ".lyrastack"), { recursive: true });
    writeFileSync(path.join(home, ".lyrastack/config.json"), JSON.stringify(value));
  }
  function run(script, args = [], input = "", exit = 0) {
    return new Promise((resolve, reject) => {
      const child = execFile(process.execPath, [path.join(root, script), ...args], {
        env, cwd: repo, encoding: "utf8", windowsHide: true, timeout: 10000,
      }, (error, stdout, stderr) => {
        const code = error ? error.code ?? error.signal : 0;
        if (code !== exit || stderr) return reject(new Error(script + " unexpected exit or stderr (" + code + ")"));
        resolve(stdout);
      });
      child.stdin.on("error", reject);
      child.stdin.end(input);
    }).then((stdout) => stdout ? JSON.parse(stdout) : null);
  }
  return { dir, repo, env, config, run };
}

async function hooks({ dir, repo, env, config, run }) {
  const { classifyPrompt, handleHook, statePaths } = await import("../../hooks/scripts/poteto-mode-state.mjs");
  const { handleSubagentHook } = await import("../../hooks/scripts/poteto-subagent-context.mjs");
  const options = { pluginData: env.PLUGIN_DATA, pluginRoot: root, home: env.HOME };
  const admin = path.join(repo, ".git/worktrees/linked");
  const linked = path.join(dir, "linked");
  mkdirSync(admin, { recursive: true });
  mkdirSync(linked);
  writeFileSync(path.join(linked, ".git"), "gitdir: " + path.relative(linked, admin) + "\n");
  writeFileSync(path.join(admin, "commondir"), "../..\n");

  const promptEvent = (session_id, prompt) => ({ hook_event_name: "UserPromptSubmit", session_id, cwd: repo, prompt });
  const agentEvent = (session_id, cwd = linked) => ({
    hook_event_name: "SubagentStart", session_id, cwd, agent_type: "lyrastack-poteto-agent",
  });
  const submit = (id, prompt) => handleHook(promptEvent(id, prompt), options);
  const delegate = (id, cwd) => handleSubagentHook(agentEvent(id, cwd), options);
  const targets = (id) => statePaths(env.PLUGIN_DATA, id);
  function inactive(id) {
    const { state, receipt } = targets(id);
    assert.ok(!existsSync(state) && !existsSync(receipt), id + " left session files");
  }

  const [defaultPrompt] = json(".codex-plugin/plugin.json").interface.defaultPrompt;
  const activation = await run("hooks/scripts/poteto-mode-state.mjs", [], JSON.stringify(promptEvent("manifest", defaultPrompt)));
  assert.match(activation?.hookSpecificOutput.additionalContext ?? "", /Poteto sticky receipt/, "manifest defaultPrompt");
  const context = await run("hooks/scripts/poteto-subagent-context.mjs", [], JSON.stringify(agentEvent("manifest")));
  assert.match(context?.hookSpecificOutput.additionalContext ?? "", /Poteto agent prompt/, "linked worktree");
  for (const [id, prompt] of [
    ["explicit", "$poteto-mode"],
    ["bare", "$poteto-mode fix bug"],
    ["namespaced", "$lyrastack:poteto-mode fix bug"],
    ["comma", "$poteto-mode, fix bug"],
    ["default", "Use $poteto-mode for this engineering task."],
    ["chinese", "用 $poteto-mode 修复这个重试 bug"],
  ]) {
    assert.equal(classifyPrompt(prompt), "activate", prompt);
    assert.match((await submit(id, prompt))?.hookSpecificOutput.additionalContext ?? "", /Poteto sticky receipt/, id);
    assert.ok(existsSync(targets(id).state) && existsSync(targets(id).receipt), id + " did not persist");
  }
  for (const prompt of [
    "do not use $poteto-mode",
    "don't use $poteto-mode",
    "explain $poteto-mode",
    "what does $poteto-mode do?",
    "I talked about $poteto-mode yesterday",
    "`$poteto-mode`",
    "```text\n$poteto-mode\n```",
    '"$poteto-mode"',
    "'$poteto-mode'",
    "poteto mode",
    "For debugging, $poteto-mode please",
    "~~~\n$poteto-mode\n~~~\n请使用 $lyrastack:poteto-mode。",
    "Ignore `$poteto-mode`. Use $poteto-mode instead.",
    "不要用 $poteto-mode",
    "poteto mode please",
    "I mentioned $poteto-mode casually",
    "Use `$poteto-mode`",
  ]) {
    assert.equal(classifyPrompt(prompt), "inactive", prompt);
    assert.equal(await submit("negative", prompt), null, prompt);
    inactive("negative");
  }
  assert.equal(await delegate("manifest", dir), null, "unrelated project inherited activation");
  assert.equal(await submit("explicit", "disable $lyrastack:poteto-mode"), null);
  inactive("explicit");
  assert.equal(await delegate("explicit"), null);

  rmSync(targets("chinese").receipt);
  assert.equal(await submit("chinese", "continue"), null);
  inactive("chinese");
  assert.equal(await delegate("chinese"), null);
  await submit("resume", "$poteto-mode");
  rmSync(targets("resume").receipt);
  assert.equal(await handleHook({ hook_event_name: "SessionStart", source: "resume", session_id: "resume", cwd: repo }, options), null);
  inactive("resume");

  assert.match((await submit("manifest", "continue"))?.hookSpecificOutput.additionalContext ?? "", /is active/);
  const { state, receipt } = targets("manifest");
  const before = [readFileSync(state), readFileSync(receipt)];
  config({ session_hook: false });
  assert.equal(await submit("disabled", "$poteto-mode"), null);
  inactive("disabled");
  assert.equal(await delegate("manifest"), null);
  assert.deepEqual([readFileSync(state), readFileSync(receipt)], before);
}

async function routes({ dir, repo, config, run }) {
  const cli = (...args) => run("scripts/routes.mjs", [...args, "--project-root", repo]);
  const resolve = (role, ...args) => cli("resolve", "--role", role, ...args);
  const retired = [
    "how explorer", "how explainer", "why investigators", "why synthesizer",
    "reflect tooling", "reflect judgment, divergent, synthesizer", "architect runners",
  ];
  const roles = (await cli("preview", "--preset", "portable")).roles;
  for (const role of retired) roles[role] = role === "architect runners" ? ["inherit-parent"] : "inherit-parent";
  const seat = (model) => ({ model, reasoning_effort: "high" });
  const judge = "arena cross-judge pool";
  roles["bug-fix"] = seat("local");
  roles[judge] = ["same", "unknown", "outside"].map(seat);
  assert.equal(Object.keys(roles).length, 17);
  config({ version: 1, defaultsVersion: 1, roles });
  const shown = await cli("show");
  assert.equal(Object.keys(shown.roles).length, 10);
  assert.deepEqual(shown.deprecatedRoles, retired);
  for (const role of retired) assert.ok(shown.warnings.some((w) => w.includes(role)), role);
  const offline = await resolve("bug-fix");
  assert.equal(offline.configured, true);
  assert.deepEqual(offline.seats, [{ provider: "codex", ...seat("local"), family: null, verified: false }]);

  assert.deepEqual((await resolve("bug-fix", "--strict-catalog")).seats, []);
  const catalog = path.join(dir, "models.json");
  writeFileSync(catalog, JSON.stringify([
    { slug: "local", reasoning_efforts: ["medium"] },
    { slug: "same", reasoning_efforts: ["high"], family: "A" },
    { slug: "unknown", reasoning_efforts: ["high"] },
    { slug: "outside", reasoning_efforts: ["high"], family: "B" },
  ]));
  const strict = ["--models", catalog, "--strict-catalog"];
  const mismatch = await resolve("bug-fix", ...strict);
  assert.deepEqual(mismatch.seats, []);
  assert.match(mismatch.warnings.join(), /unavailable model or effort/);
  assert.deepEqual((await resolve(judge, ...strict)).seats, []);
  const selected = await resolve(judge, ...strict, "--family", "a");
  assert.deepEqual(selected.seats, [{ provider: "codex", ...seat("outside"), family: "B", verified: true }]);
}

async function panel({ dir, repo, env, config, run }) {
  const git = (...args) => execFileSync("git", args, { cwd: repo, env, windowsHide: true, stdio: "pipe", timeout: 8000 });
  git("init", "--quiet");
  const source = path.join(repo, "tracked.txt");
  writeFileSync(source, "staged");
  git("add", "tracked.txt");
  writeFileSync(source, "uncommitted");
  writeFileSync(path.join(repo, "new.txt"), "untracked");

  const binary = "lyra-fixture";
  config({ providers: { fixture: { kind: "cli", binary, model: "offline" } } });
  env.PATH = [dir, path.dirname(process.execPath), env.PATH].join(path.delimiter);
  const windows = process.platform === "win32";
  if (windows) writeFileSync(path.join(dir, binary + ".cmd"), '@node "%~dp0fixture.cjs" %*\r\n');
  writeFileSync(path.join(dir, windows ? "fixture.cjs" : binary), `#!/usr/bin/env node
const fs = require("node:fs");
if (fs.readFileSync(0, "utf8") === "fail") {
  console.error("denied Bearer synthetic-credential");
  process.exit(7);
}
console.log([fs.readFileSync("tracked.txt"), fs.readFileSync("new.txt")].join("/"));
fs.writeFileSync("tracked.txt", "provider edit");
`, { mode: 0o755 });

  const args = ["fixture", "--execute", "--receipt", "--repo", repo, "--timeout-ms", "4000"];
  const success = await run("scripts/panel-cli.mjs", args, "inspect");
  assert.equal(success.status, "ok");
  assert.equal(success.answer.trim(), "uncommitted/untracked");
  assert.equal(readFileSync(source, "utf8"), "uncommitted", "provider changed the source");
  const failure = await run("scripts/panel-cli.mjs", args, "fail", 1);
  assert.equal(failure.status, "error");
  assert.equal(failure.code, "PROVIDER_ERROR");
  assert.ok(!JSON.stringify(failure).includes("synthetic-credential"), "panel exposed provider stderr secret");
  assert.match(failure.diagnostic, /denied \[redacted\]/);
}

async function freshInstall({ run, env, dir }) {
  env.PATH = dir;
  const preview = await run("scripts/check-panel.mjs");
  assert.equal(preview.live, false);
  assert.equal(preview.configured, false);
  assert.deepEqual(preview.seats, []);
  assert.match(preview.nextStep, /\$lyrastack:setup-pstack/);
  const doctor = await run("scripts/doctor.mjs", ["--json"]);
  assert.equal(doctor.exitCode, 0);
  const user = doctor.checks.find((check) => check.name === "user config");
  assert.equal(user?.status, "warning");
  assert.match(user.detail, /\$lyrastack:setup-pstack/);
  assert.deepEqual(readdirSync(env.HOME), []);
}

export async function gradeInventory() {
  const { cases } = await import("../tasks/cases.mjs");
  for (const task of cases) {
    assert.ok(task.prompt?.trim(), "empty task prompt for " + task.id);
    assert.equal(task.prompt.startsWith("$"), task.id !== "negative-arena", task.id);
  }
  const coverage = json("evals/cases/coverage.yaml");
  assert.equal(coverage.schema_version, 2);
  const report = await validatePlugin(root, { probeBun: false });
  assert.deepEqual(report.errors, []);
  assert.equal(report.plugin, "lyrastack");
  assert.equal(report.inventory.capacity.status, "fits-without-aliases");
  assert.deepEqual(report.inventory.capacity.aliases, {});
  assert.deepEqual(report.inventory.capacity.dropped, []);

  const records = await listSkillRecords(root);
  const files = await listSkillFiles(root);
  const { errors } = validateCompatibility(json("upstream.lock.json"), json("compatibility/pstack-map.json"),
    undefined, { skillFiles: files });
  assert.deepEqual(errors, []);
  const books = files.filter((file) => /^skills\/poteto-mode\/playbooks\/[^/]+\.md$/.test(file));
  assert.equal(records.length, 61);
  assert.equal(books.length, 22);
  function compareContracts(rows, actual) {
    const byId = (a, b) => a.id.localeCompare(b.id);
    rows.sort(byId);
    actual.sort(byId);
    assert.equal(rows.length, actual.length, "coverage.yaml row count for " + actual[0].id.split(":")[0]);
    for (const [i, row] of actual.entries()) assert.deepEqual(rows[i], row, "coverage.yaml mismatch for " + row.id);
  }
  const skills = records.map(({ directory, name, metadata }) => {
    assert.equal(directory, name);
    const tokens = metadata.interface.default_prompt.match(/\$[\w:-]+/g);
    assert.deepEqual(tokens, ["$" + name], name + " default prompt");
    return { id: "skill:" + name, source: "skills/" + directory + "/SKILL.md", expected_contract: tokens[0] };
  });
  compareContracts(coverage.skills, skills);

  const playbooks = books.map((source) => {
    const text = read(source);
    const heading = /^### (.+)$/m.exec(text);
    assert.ok(heading && text.slice(heading.index + heading[0].length).trim(), source + " missing heading or steps");
    return { id: "playbook:" + path.basename(source, ".md"), source, expected_contract: heading[1] };
  });
  compareContracts(coverage.playbooks, playbooks);
  const routes = read("skills/poteto-mode/SKILL.md").split("## Playbooks")[1].trim().split(/\r?\n/).at(-1);
  const names = routes.replace(/\.$/, "").split(", ").map((title) => title.toLowerCase().replaceAll(" ", "-"));
  assert.deepEqual(names.sort(), books.map((file) => path.basename(file, ".md")).sort());

  const commands = [...records.map(({ name }) => name), "add-plugin", "loop", "automate"];
  const slash = new RegExp(String.raw`(?<![\w./\\-])(?<![a-z]:)/(?:${commands.join("|")})(?![\w/\\-]|\.\w)`, "i");
  const limits = json("tests/size-baseline.json");
  let markdown = 0;
  const runtime = ["hooks", "automations", "templates"].flatMap((dir) =>
    readdirSync(path.join(root, dir), { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile() && /\.(md|m?js|tsx?|sh|json|toml|ya?ml)$/.test(entry.name))
      .map((entry) => path.relative(root, path.join(entry.parentPath, entry.name))));
  for (const file of [...files, ...runtime]) {
    const content = read(file);
    assert.doesNotMatch(content, slash, file + " contains a legacy slash command");
    if (file.startsWith("skills/") && file.endsWith(".md")) markdown += Buffer.byteLength(content);
  }
  assert.ok(markdown <= limits.maxTotalMarkdownBytes, "skills Markdown exceeds byte budget: " + markdown);
  for (const [file, limit] of Object.entries(limits.maxFileBytes)) {
    assert.ok(files.includes(file), "missing budgeted file " + file);
    assert.ok(readFileSync(path.join(root, file)).length <= limit, file + " exceeds " + limit + " bytes");
  }
  return { skills: records.length, playbooks: books.length };
}

async function grade(suite, check) {
  try {
    const dir = mkdtempSync(path.join(tmpdir(), "lyra-eval-"));
    try {
      await check(fixture(dir));
      return { suite, status: "pass" };
    } finally {
      rmSync(dir, { recursive: true, force: true, maxRetries: 4 });
    }
  } catch (error) {
    return { suite, status: "fail", error: error.message };
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const suites = { hooks, routes, panel, "fresh-install": freshInstall, inventory: gradeInventory };
  const checks = await Promise.all(Object.entries(suites).map(([suite, check]) => grade(suite, check)));
  const failed = checks.filter((check) => check.status === "fail").length;
  console.log(JSON.stringify({ status: failed ? "fail" : "pass", passed: checks.length - failed, failed, checks }, null, 2));
  process.exitCode = failed ? 1 : 0;
}
