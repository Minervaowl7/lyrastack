import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { runDoctor } from "../scripts/doctor.mjs";

const root = path.resolve(import.meta.dirname, "..");
const detail = (report, name) => report.checks.find((check) => check.name === name)?.detail;

function fixture(t) {
  const home = mkdtempSync(path.join(tmpdir(), "lyra-doctor-"));
  t.after(() => rmSync(home, { recursive: true, force: true, maxRetries: 5 }));
  const project = path.join(home, "project");
  const options = { userHome: home, projectRoot: project };
  const put = (name, text) => {
    const file = path.join(home, name);
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, text, { mode: 0o755 });
    return file;
  };
  const run = (expected, pluginRoot = root, args = []) => {
    const result = spawnSync(process.execPath, ["scripts/doctor.mjs", "--user-home", home,
      "--project-root", project, "--plugin-root", pluginRoot, "--json", ...args], {
      encoding: "utf8", env: { ...process.env, PATH: home, PATHEXT: ".EXE;.CMD;.BAT",
        CODEX_APP_RUNTIME_CLI_PATH: path.join(home, "desktop") },
    });
    assert.equal(result.status, expected, result.stderr + result.stdout);
    const report = JSON.parse(result.stdout);
    assert.equal(report.exitCode, expected);
    return report;
  };
  return { home, options, put, run };
}

test("fresh setup is read-only with optional tools missing", (t) => {
  const { home, run } = fixture(t);
  const report = run(0);
  for (const name of ["bun", "codex", "kimi", "agy", "dsh-crew", "user config"])
    assert.equal(report.checks.find((check) => check.name === name).status, "warning", name);
  assert.equal(detail(report, "session_hook"), "enabled");
  assert.equal(detail(report, "hooks"), undefined);
  assert.deepEqual(readdirSync(home), []);
});

test("--hooks queries the selected host by project, fails on modified trust and redacts host errors", (t) => {
  const { put, run, options } = fixture(t);
  const cwd = options.projectRoot;
  mkdirSync(cwd);
  const hooks = ["sessionStart", "stop", "sessionEnd", "subagentStart", "userPromptSubmit"].map(eventName => ({
    eventName, pluginId: "lyrastack@lyrastack-local", source: "plugin", enabled: true, trustStatus: "trusted",
    sourcePath: path.join(root, "hooks/hooks.json"), command: "secret-command",
  }));
  const host = (name, response) => {
    const script = `#!${process.execPath}
require("node:readline").createInterface({ input: process.stdin }).on("line", line => {
  const { id, method, params } = JSON.parse(line);
  if (method === "initialized") return;
  if (method === "initialize") return console.log(JSON.stringify({ id, result: {} }));
  require("node:assert/strict").deepEqual({ method, params }, { method: "hooks/list", params: { cwds: [${JSON.stringify(cwd)}] } });
  console.log(JSON.stringify({ id, ...${JSON.stringify(response)} }));
});`;
    if (process.platform !== "win32") return put(name, script);
    put(name + ".cjs", script);
    return put(name + ".cmd", 'node "%~dp0' + name + '.cjs" %*');
  };
  const result = { data: [{ cwd, hooks, errors: [], warnings: [] }] };
  const clean = host("clean", { result });
  hooks[4].trustStatus = "modified";
  host("desktop", { result });
  const failed = host("failed", { error: { message: "secret-stderr" } });
  const modified = run(1, root, ["--hooks"]);
  assert.match(detail(modified, "hooks"), /userPromptSubmit.*modified.*\/hooks/);
  assert.doesNotMatch(JSON.stringify(modified), /secret-command/);
  const queryError = run(1, root, ["--hooks", "--codex", failed]);
  assert.match(detail(queryError, "hooks"), /hooks\/list/);
  assert.doesNotMatch(JSON.stringify(queryError), /secret-stderr/);
  assert.match(detail(run(0, root, ["--hooks", "--codex", clean]), "hooks"), /trusted/);
  put(".lyrastack/config.json", '{"version":1,"roles":{},"session_hook":false}');
  assert.match(detail(run(1, root, ["--hooks", "--codex", clean]), "session_hook"), /disabled.*\/hooks/);
  const resultWithHome = spawnSync(process.execPath,
    ["scripts/doctor.mjs", "--hooks", "--codex", clean, "--project-root", cwd, "--json"], {
      encoding: "utf8", env: { ...process.env, HOME: path.dirname(cwd), USERPROFILE: cwd },
    });
  assert.equal(resultWithHome.status, 1);
  assert.match(detail(JSON.parse(resultWithHome.stdout), "session_hook"), /disabled/);
});

test("resolves launchers without running them and reports registration and retired roles", (t) => {
  const { home, run, put } = fixture(t);
  for (const name of ["codex", "kimi", "agy"]) {
    const script = 'require("node:fs").writeFileSync(' + JSON.stringify(path.join(home, "ran")) + ',"")';
    if (process.platform === "win32") {
      put(name + ".cjs", script);
      put(name + ".cmd", 'node "%~dp0' + name + '.cjs" %*');
    } else put(name, "#!" + process.execPath + "\n" + script);
  }
  put(".codex/config.toml", '[mcp_servers."dsh-crew"]\ncommand = "node"\n[other]\nenabled = false');
  const retired = ["how explorer", "how explainer", "why investigators", "why synthesizer", "reflect tooling",
    "reflect judgment, divergent, synthesizer", "architect runners"];
  const config = JSON.stringify({
    version: 1, session_hook: false, roles: Object.fromEntries(retired.map((name) => [name, "inherit-parent"])),
    providers: { custom: { kind: "cli", binary: "kimi", model: "test" } },
  });
  const file = put(".lyrastack/config.json", config);
  put("project/.lyrastack/config.json", '{"version":1,"roles":{"arena runners":["custom"]}}');
  const before = readdirSync(home, { recursive: true });
  const report = run(0);
  for (const name of ["codex", "kimi", "agy"]) assert.ok(detail(report, name).includes(name));
  assert.equal(detail(report, "session_hook"), "disabled");
  assert.equal(detail(report, "dsh-crew"), "registered");
  for (const role of retired) assert.ok(report.checks.some(check => check.detail.endsWith(role)));
  assert.equal(readFileSync(file, "utf8"), config);
  assert.deepEqual(readdirSync(home, { recursive: true }), before);
  put(".codex/config.toml", "[mcp_servers.dsh-crew]\nenabled = false");
  assert.equal(detail(run(0), "dsh-crew"), "disabled");
});

test("invalid layers fail independently and never print corrupt JSON", (t) => {
  const { put, run } = fixture(t);
  put(".lyrastack/config.json", "{private");
  put("project/.lyrastack/config.json", '{"version":1,"roles":{},"providers":{}}');
  const report = run(1);
  assert.deepEqual(report.checks.filter(c => c.status === "error").map(c => c.name), ["user config", "project config"]);
  assert.doesNotMatch(JSON.stringify(report), /private/);
  put(".lyrastack/config.json", '{"version":1,"roles":{}}');
  put("project/.lyrastack/config.json", '{"version":1,"roles":{"bad":"inherit-parent"}}');
  assert.match(detail(run(1), "project config"), /unknown workflow role/);
});

test("doctor enforces the Node floor", async (t) => {
  const { options } = fixture(t);
  for (const [nodeVersion, expected] of [["22.17.9", 1], ["22.18.0", 0], ["23.0.0", 0]])
    assert.equal((await runDoctor({ ...options, nodeVersion })).exitCode, expected);
});

test("cache dependencies warn, broken hooks and manifests fail", (t) => {
  const { home, run } = fixture(t);
  const copy = path.join(home, ".codex/plugins/cache/lyrastack/1");
  for (const dir of [".codex-plugin", ".agents/plugins", "skills", "hooks", "README.md", "docs/guide"])
    cpSync(path.join(root, dir), path.join(copy, dir), {
      recursive: true, filter: file => path.basename(file) !== "node_modules",
    });
  mkdirSync(path.join(copy, "node_modules"));
  assert.match(detail(run(0, copy), "plugin cache"), /node_modules/);
  writeFileSync(path.join(copy, "hooks/hooks.json"), "{}");
  assert.match(detail(run(1, copy), "plugin"), /hooks/);
  writeFileSync(path.join(copy, ".codex-plugin/plugin.json"), "{");
  assert.match(detail(run(1, copy), "plugin"), /invalid/);
});
