import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { exerciseTurns } from "./helpers/installed-turns.mjs";
import { discoverHooks } from "./helpers/codex-hook-discovery.mjs";
import { inspectHookTrust } from "../scripts/hook-trust.mjs";
import { invocation, resolveBinary } from "../scripts/provider-registry.mjs";
import { hostQuery } from "../scripts/host-query.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const enabled = process.env.PSTACK_RUN_INSTALLED_SMOKE === "1";

const cli = resolveBinary("codex");
function codex(args, codexHome, json = true) {
  let output;
  try {
    if (!cli) throw Object.assign(new Error("missing CLI"), { code: "ENOENT" });
    output = execFileSync(...invocation(cli, args, {
      env: { ...process.env, CODEX_HOME: codexHome, HOME: path.join(path.dirname(codexHome), "user-home") },
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    }));
  } catch (error) {
    if (error.code === "ENOENT") {
      throw new Error("Codex CLI prerequisite is unavailable; the release gate fails closed", { cause: error });
    }
    throw error;
  }
  return json ? JSON.parse(output) : output.trim();
}

async function pathExists(target) {
  try {
    await fs.stat(target);
    return true;
  } catch (error) {
    if (error.code === "ENOENT") return false;
    throw error;
  }
}

async function filesBelow(target) {
  const result = [];
  async function visit(directory) {
    let entries;
    try {
      entries = await fs.readdir(directory, { withFileTypes: true });
    } catch (error) {
      if (error.code === "ENOENT") return;
      throw error;
    }
    for (const entry of entries) {
      const absolute = path.join(directory, entry.name);
      if (entry.isDirectory()) await visit(absolute);
      else if (entry.isFile()) result.push(absolute);
    }
  }
  await visit(target);
  return result;
}

async function pluginSnapshot(root) {
  const entries = await fs.readdir(root, { recursive: true, withFileTypes: true });
  return Promise.all(entries.map(async (entry) => {
    const absolute = path.join(entry.parentPath, entry.name);
    const value = entry.isSymbolicLink() ? `symlink:${await fs.readlink(absolute)}`
      : entry.isDirectory() ? "directory"
      : createHash("sha256").update(await fs.readFile(absolute)).digest("hex");
    return [path.relative(root, absolute), value];
  }));
}

test("clean Codex profile installs, validates, and tears down the complete plugin", { skip: !enabled }, async (context) => {
  const temporary = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), "pstack-installed-smoke-")));
  context.after(() => fs.rm(temporary, { recursive: true, force: true, maxRetries: 15, retryDelay: 200 }));
  const codexHome = path.join(temporary, "codex-home");
  const marketplaceRoot = path.join(temporary, "marketplace");
  const projectRoot = path.join(temporary, "project");
  const userHome = path.join(temporary, "user-home");
  const pluginSource = path.join(marketplaceRoot, "lyrastack");
  await Promise.all([
    fs.mkdir(codexHome, { recursive: true }),
    fs.mkdir(projectRoot, { recursive: true }),
    fs.mkdir(userHome, { recursive: true }),
  ]);
  await fs.cp(root, pluginSource, {
    recursive: true,
    filter: (source) => !source.split(path.sep).some((part) => part === ".git" || part === ".codegraph" || part === "node_modules"),
  });
  const sourceManifest = JSON.parse(await fs.readFile(path.join(pluginSource, ".codex-plugin/plugin.json"), "utf8"));
  const pluginId = `${sourceManifest.name}@lyrastack-local`;

  const version = codex(["--version"], codexHome, false);
  assert.match(version, /^codex-cli \d+\.\d+\.\d+/);
  context.diagnostic(`installed smoke Codex: ${version}; no remote model or connector required`);

  const market = codex(["plugin", "marketplace", "add", pluginSource, "--json"], codexHome);
  assert.equal(market.marketplaceName, "lyrastack-local");
  const available = codex(["plugin", "list", "--available", "--json"], codexHome);
  assert.deepEqual(available.available.map((entry) => entry.pluginId), [pluginId]);
  assert.equal(available.available[0].version, sourceManifest.version);

  const installation = codex(["plugin", "add", pluginId, "--json"], codexHome);
  assert.equal(installation.version, sourceManifest.version);
  const installedRoot = installation.installedPath;
  assert.equal(path.isAbsolute(installedRoot), true);
  assert.equal(await pathExists(installedRoot), true);
  assert.ok((await filesBelow(installedRoot)).length > 0);
  assert.ok(await pathExists(path.join(installedRoot, ".codex-plugin/plugin.json")));
  assert.equal(await pathExists(path.join(installedRoot, "node_modules")), false);
  assert.equal(await pathExists(path.join(installedRoot, ".git")), false);

  const hookBinaries = ["codex", ...(process.env.PSTACK_CODEX_APP_BINARY ? [process.env.PSTACK_CODEX_APP_BINARY] : [])];
  const hookEnv = { ...process.env, CODEX_HOME: codexHome, HOME: userHome };
  const beforeHooks = [];
  for (const binary of hookBinaries) {
    const discovered = await discoverHooks(binary, { cwd: projectRoot, env: hookEnv });
    assert.equal(discovered.data.length, 1);
    const [entry] = discovered.data;
    assert.deepEqual(entry.errors, []);
    assert.deepEqual(entry.warnings, []);
    assert.deepEqual(entry.hooks.map((hook) => hook.eventName).sort(), ["sessionEnd", "sessionStart", "stop", "subagentStart", "userPromptSubmit"]);
    assert.ok(entry.hooks.every((hook) => hook.trustStatus === "untrusted"));
    beforeHooks.push(discovered);
  }
  context.diagnostic(`hook discovery checked ${hookBinaries.length} runtime(s); trust checks use a temporary profile only`);
  const beforeLaunch = await pluginSnapshot(installedRoot);
  const routes = path.join(installedRoot, "scripts/routes.mjs");
  const route = (...args) => JSON.parse(execFileSync(process.execPath, [routes, ...args,
    "--user-home", userHome, "--project-root", projectRoot], { encoding: "utf8", cwd: projectRoot }));
  assert.equal(Object.keys(route("apply", "--scope", "user", "--preset", "portable").roles).length, 10);
  assert.equal(route("resolve", "--role", "swarm workers").seats[0].provider, "inherit");
  const watcher = path.join(installedRoot, "skills/poteto-mode/scripts/watch-pr");
  const [bin, ...args] = process.platform === "win32"
    ? ["bun", path.join(watcher, "runner.ts")] : [path.join(watcher, "watch-pr")];
  const launch = () => execFileSync(bin, [...args, "--help"], {
    cwd: projectRoot,
    env: { ...process.env, XDG_CACHE_HOME: path.join(temporary, "runtime-cache") },
    encoding: "utf8",
  });
  assert.match(launch(), /Usage: watch-pr/);
  assert.match(launch(), /Usage: watch-pr/);
  assert.deepEqual(await pluginSnapshot(installedRoot), beforeLaunch, "cold and warm launches must preserve the plugin fingerprint");
  for (const [index, binary] of hookBinaries.entries()) {
    assert.deepEqual(await discoverHooks(binary, { cwd: projectRoot, env: hookEnv }), beforeHooks[index], "Codex must discover the same hook fingerprints after bootstrapping");
  }
  const legacyModules = path.join(installedRoot, "skills/poteto-mode/scripts/node_modules");
  await fs.mkdir(path.join(legacyModules, ".bin"), { recursive: true });
  await fs.symlink("../typescript/bin/tsc", path.join(legacyModules, ".bin/tsc"));
  for (const binary of hookBinaries) {
    const rejected = await discoverHooks(binary, { cwd: projectRoot, env: hookEnv });
    assert.deepEqual(rejected.data[0].hooks, []);
    assert.match(rejected.data[0].warnings.join("\n"), /failed to fingerprint plugin contents: unsupported plugin entry type:/);
  }
  await fs.rm(legacyModules, { recursive: true });

  const options = { cwd: projectRoot, env: hookEnv };
  const roots = { projectRoot, pluginRoot: installedRoot };
  const binary = hookBinaries[0];
  const untrusted = await discoverHooks(binary, options);
  assert.equal(inspectHookTrust(untrusted, roots).status, "error");
  const edits = untrusted.data[0].hooks.map((hook) => ({
    keyPath: `hooks.state."${hook.key}".trusted_hash`,
    value: hook.currentHash,
    mergeStrategy: "replace",
  }));
  assert.equal(edits.length, 5);
  const written = await hostQuery(binary, options, "config/batchWrite", { edits });
  assert.equal(written.status, "ok");
  const checkTrust = async () => inspectHookTrust(await discoverHooks(binary, options), roots);
  assert.equal((await checkTrust()).status, "ok");
  const readme = path.join(installedRoot, "README.md");
  const original = await fs.readFile(readme);
  await fs.appendFile(readme, "\nUpdated documentation\n");
  const changed = await checkTrust();
  assert.equal(changed.status, "error");
  assert.match(changed.detail, /modified/);
  await fs.writeFile(readme, original);
  assert.equal((await checkTrust()).status, "ok");

  const validator = await import(`${pathToFileURL(path.join(installedRoot, "scripts/validate-plugin.mjs")).href}?smoke=${Date.now()}`);
  const validation = await validator.validatePlugin(installedRoot, { probeBun: true });
  assert.deepEqual(validation.errors, []);
  const records = await validator.listSkillRecords(installedRoot);
  assert.equal(validation.inventory.discovered, records.length);
  assert.equal(validation.inventory.capacity.evaluated, records.length);
  assert.equal(
    records.every((record) => `${validation.plugin}:${record.name}`.length <= validation.inventory.capacity.identityLimit),
    true,
  );
  assert.equal(validation.inventory.capacity.dropped.length, 0);
  assert.equal(records.every((record) => record.metadata.policy.allow_implicit_invocation === false), true);
  const representative = JSON.parse(await fs.readFile(path.join(installedRoot, "evals/cases/representative.yaml"), "utf8"));
  assert.deepEqual(
    new Set(representative.cases.map((entry) => entry.category)),
    new Set(["direct", "indirect", "incomplete-input", "negative-trigger", "unsupported-action", "setup", "hook", "connector-boundary"]),
  );
  assert.ok(await pathExists(path.join(installedRoot, "evals/rubrics/behavioral-parity.md")));

  const setup = await import(`${pathToFileURL(path.join(installedRoot, "skills/setup-pstack/scripts/manage-agents.mjs")).href}?smoke=${Date.now()}`);
  const projectInstall = await setup.installAgents({ pluginRoot: installedRoot, projectRoot, userHome, scope: "project" });
  assert.equal(projectInstall.files.length, 2);
  assert.equal((await setup.uninstallAgents({ projectRoot, userHome, scope: "project" })).status, "uninstalled");
  const userInstall = await setup.installAgents({ pluginRoot: installedRoot, projectRoot, userHome, scope: "user" });
  assert.equal(userInstall.files.length, 2);

  const hook = await import(`${pathToFileURL(path.join(installedRoot, "hooks/scripts/poteto-mode-state.mjs")).href}?smoke=${Date.now()}`);
  const status = await import(`${pathToFileURL(path.join(installedRoot, "scripts/poteto-hook-status.mjs")).href}?smoke=${Date.now()}`);
  const pluginData = path.join(temporary, "plugin-data");
  const input = { hook_event_name: "UserPromptSubmit", session_id: "smoke-a", cwd: projectRoot, prompt: "$poteto-mode verify" };
  assert.match((await hook.handleHook(input, { pluginData })).hookSpecificOutput.additionalContext, /sticky receipt/);
  assert.equal((await status.hookStatus({ pluginData, sessionId: "smoke-a", cwd: projectRoot })).status, "active");
  assert.equal(await hook.handleHook({ ...input, session_id: "smoke-b", prompt: "continue" }, { pluginData }), null);
  await hook.handleHook({ ...input, prompt: "disable $poteto-mode" }, { pluginData });
  assert.equal((await status.hookStatus({ pluginData, sessionId: "smoke-a", cwd: projectRoot })).status, "current-turn-only");

  if (process.env.LYRASTACK_TEST_TURNS === "1") {
    await exerciseTurns({ ...options, cli, installedRoot, userHome, codexHome });
    context.diagnostic("Verified skill injection, installed delegate, Stop reminder, resume, disable and structured output against a loopback provider.");
  }
  assert.equal((await setup.uninstallAgents({ projectRoot, userHome, scope: "user" })).status, "uninstalled");

  const removed = codex(["plugin", "remove", pluginId, "--json"], codexHome);
  assert.equal(removed.pluginId, pluginId);
  assert.equal(await pathExists(installedRoot), false);
  codex(["plugin", "marketplace", "remove", "lyrastack-local", "--json"], codexHome);
  const after = codex(["plugin", "list", "--available", "--json"], codexHome);
  assert.deepEqual(after, { installed: [], available: [] });
  assert.deepEqual(await filesBelow(path.join(codexHome, "plugins/cache/lyrastack-local")), []);
  assert.equal(await pathExists(path.join(projectRoot, ".codex/lyrastack-agent-receipt.json")), false);
  assert.equal(await pathExists(path.join(userHome, ".codex/lyrastack-agent-receipt.json")), false);
});
