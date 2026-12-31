import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { chmodSync, mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import {
  builtins, getDefaultPanelProviders, getProviders, invocation, killProcessTree, mergeProviders, resolveBinary,
  validateProviders,
} from "../scripts/provider-registry.mjs";

function fixture(t) {
  const dir = realpathSync(mkdtempSync(path.join(tmpdir(), "provider test-")));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  function file(name, content = "") {
    const target = path.join(dir, name);
    mkdirSync(path.dirname(target), { recursive: true });
    writeFileSync(target, content);
    return target;
  }
  return { dir, file };
}

test("built-ins are immutable, ordered, and only CLI providers run candidates", () => {
  const ids = ["dsh-crew-x", "kimi-code", "kimi-code-k3.2-flash-max", "agy-neon", "agy-helium"];
  assert.deepEqual(Object.keys(builtins), ids);
  assert.deepEqual(Object.values(builtins).map(({ id, kind, binary, model, effort, family, sandboxNote }) => {
    assert.ok(sandboxNote);
    assert.equal(builtins[id].id, id);
    return [kind, binary, model, effort, family];
  }), [
    ["mcp", null, null, null, null],
    ["cli", "kimi", "kimi-code/k3.1-pro", null, "kimi"],
    ["cli", "kimi", "kimi-code/k3.2-flash", "max", "kimi"],
    ["cli", "agy", "gemini-4-neon-high", "high", "gemini"],
    ["cli", "agy", "gemini-helium-medium", "medium", "gemini"],
  ]);
  assert.deepEqual(getDefaultPanelProviders("arena runners"), ids.slice(1));
  assert.deepEqual(getDefaultPanelProviders("arena cross-judge pool"), ids);
  assert.deepEqual(getDefaultPanelProviders("interrogate reviewers"), ids);
  assert.throws(() => { builtins.extra = {}; }, TypeError);
  assert.throws(() => { builtins["kimi-code"].model = "changed"; }, TypeError);
  assert.throws(() => builtins["agy-neon"].defaultPanels.pop(), TypeError);
});

const cli = { kind: "cli", binary: "custom-tool", model: "org/tool-v1", effort: "max", family: "custom" };

test("user registry merges custom CLI, MCP and overrides without changing built-ins", (t) => {
  const { dir, file } = fixture(t);
  assert.deepEqual(getProviders(dir), builtins);
  const providers = {
    "custom.1_x": { ...cli, defaultPanels: ["arena runners"] },
    remote: { kind: "mcp", binary: null, model: null, sandboxNote: "Read only" },
    "kimi-code": { model: "other/model", defaultPanels: [] },
  };
  file(".lyrastack/config.json", JSON.stringify({ version: 1, roles: {}, providers }));
  const merged = getProviders(dir);
  assert.deepEqual(merged, mergeProviders(providers));
  assert.equal(merged["kimi-code"].binary, "kimi");
  assert.equal(merged.remote.family, null);
  assert.equal(merged["kimi-code"].model, "other/model");
  assert.equal(merged["kimi-code"].family, null);
  assert.equal(builtins["kimi-code"].model, "kimi-code/k3.1-pro");
  assert.deepEqual(getDefaultPanelProviders("arena runners", merged),
    ["kimi-code-k3.2-flash-max", "agy-neon", "agy-helium", "custom.1_x"]);
});

test("only an unchanged binding inherits the built-in family", () => {
  const family = (spec) => mergeProviders({ "agy-neon": spec })["agy-neon"].family;
  assert.equal(family({ binary: "proxy" }), null);
  assert.equal(family({ model: "gemini-looking-id" }), null);
  assert.equal(family({ kind: "mcp", binary: null }), null);
  assert.equal(family({ binary: "proxy", family: "verified" }), "verified");
  assert.equal(family({ binary: "agy", model: "gemini-4-neon-high", effort: "max" }), "gemini");
  assert.equal(family({ family: null }), null);
});

test("provider validation rejects unsafe IDs, escalation and malformed fields", () => {
  for (const id of ["", ".foo", "-a", "_a", "UP", "a/b", "a;b", "a".repeat(65), "codex", "inherit", "inherit-parent"])
    assert.throws(() => validateProviders({ [id]: cli }), /provider id/);
  for (const invalid of [
    null, [], {}, { kind: "shell" }, { kind: "mcp", binary: "exec" }, { kind: "cli" },
    ...["", "../bin", "a/b", "a\\b", "a b"].map((binary) => ({ ...cli, binary })),
    { ...cli, model: "" }, { ...cli, family: false }, { ...cli, effort: 2 },
    { ...cli, defaultPanels: ["bug-fix"] }, { ...cli, defaultPanels: "arena runners" },
    { ...cli, sandboxNote: "note\n" }, { ...cli, sandboxNote: null },
    ...["permission", "sandbox", "privileged", "extra", "args", "id"].map((key) => ({ ...cli, [key]: true })),
  ]) assert.throws(() => mergeProviders({ bad: invalid }));
  for (const field of ["binary", "model", "effort", "family"]) {
    for (const token of [...";&|\x60$<>()'\"\\*?[]{}~\r\n\0\x7f", ".."])
      assert.throws(() => mergeProviders({ bad: { ...cli, [field]: "a" + token + "b" } }));
  }
  assert.throws(() => mergeProviders({ "kimi-code": { permission: "write" } }));
});

test("PATH and explicit executables must be regular files and safe names", (t) => {
  const { dir, file } = fixture(t);
  const bin = file("tool");
  const options = { pathEnv: dir };
  if (process.platform !== "win32") assert.equal(resolveBinary("tool", "linux", options), null);
  chmodSync(bin, 0o755);
  const expected = { command: bin, resolvedPath: bin, args: [], shim: false, shell: false };
  assert.deepEqual(resolveBinary("tool", "linux", options), expected);
  assert.deepEqual(resolveBinary(bin, "linux", options), expected);
  for (const name of [dir, "not-found", "", "a\0", "a;echo", "a|b", "a&b", "a$b", "a\nb"])
    assert.equal(resolveBinary(name, "linux", options), null);
});

test("Windows resolution handles executables, npm shims, Kimi direct scripts and plain batch files", (t) => {
  const { dir, file } = fixture(t);
  const resolve = (name) => resolveBinary(name, "win32", { pathEnv: dir, pathExt: ".EXE;.CMD;.BAT" });
  const exe = file("tool.exe");
  assert.equal(resolveBinary("tool", "win32", { pathEnv: dir, pathExt: "" }).command, exe);
  assert.deepEqual(resolve("tool"), { command: exe, args: [], resolvedPath: exe, shim: false, shell: false });
  const target = file("node_modules/@openai/codex/bin/codex.js");
  const shim = file("codex.cmd", '"%_prog%" "%dp0%\\node_modules\\@openai\\codex\\bin\\codex.js" %*');
  assert.deepEqual(resolve("codex"), {
    command: process.execPath, args: [target], resolvedPath: shim, shim: true, shell: false,
  });
  assert.deepEqual(resolve(shim), resolve("codex"));
  const kimi = file("node_modules/@moonshot-ai/kimi-code/dist/main.mjs");
  assert.deepEqual(resolve("kimi").args, [kimi]);
  file("kimi.cmd", 'node "%~dp0node_modules\\@moonshot-ai\\kimi-code\\dist\\main.mjs" %*');
  assert.deepEqual(resolve("kimi").args, [kimi]);
  for (const ext of ["cmd", "bat"]) {
    const batch = file("plain." + ext, "@echo off");
    const descriptor = resolve(batch);
    assert.equal(descriptor.shell, false);
    assert.deepEqual(descriptor.args, ["/d", "/s", "/c", batch]);
  }
  file("escape.cmd", 'node "%dp0%\\..\\escape.js"');
  file("absent.cmd", 'node "%dp0%\\absent.cjs"');
  for (const name of ["escape", "absent", "missing", "a&b"]) assert.equal(resolve(name), null);
});

test("Windows short paths and parentheses are safe only for compatible launchers", (t) => {
  const { dir, file } = fixture(t);
  for (const folder of ["RUNNER~1", "Program Files (x86)"]) {
    const pathEnv = path.join(dir, folder);
    const resolve = (name) => resolveBinary(name, "win32", { pathEnv, pathExt: ".EXE;.CMD;.BAT" });
    const exe = file(folder + "/tool~1.exe");
    const target = file(folder + "/cli.js");
    const shim = file(folder + "/cli.cmd", 'node "%~dp0cli.js" %*');
    for (const name of ["tool~1", exe])
      assert.deepEqual(resolve(name), { command: exe, args: [], resolvedPath: exe, shim: false, shell: false });
    for (const name of ["cli", shim])
      assert.deepEqual(resolve(name), {
        command: process.execPath, args: [target], resolvedPath: shim, shim: true, shell: false,
      });
    for (const ext of ["cmd", "bat"]) {
      const batch = file(folder + "/plain." + ext, "@echo %~1\r\n");
      const descriptor = resolve("plain." + ext);
      assert.deepEqual(descriptor.args, ["/d", "/s", "/c", batch]);
      assert.deepEqual(resolve(batch), descriptor);
      if (process.platform === "win32") {
        const result = execFileSync(...invocation(descriptor, ["a b"], { encoding: "utf8" }));
        assert.equal(result.trim(), "a b");
      }
    }
  }
  for (const token of ";&\x60$'[]{}") {
    const exe = file("a" + token + "b.exe");
    assert.equal(resolveBinary(exe, "win32"), null);
  }
  for (const token of "&%!^") {
    const batch = file("a" + token + "b/plain.bat");
    assert.equal(resolveBinary("plain.bat", "win32", { pathEnv: path.dirname(batch) }), null);
  }
});

test("a Node shim cannot follow a directory link outside its own directory", (t) => {
  const { dir, file } = fixture(t);
  const shim = file("bin/redirect.cmd", 'node "%dp0%\\lib\\tool.js" %*');
  file("outside/tool.js");
  symlinkSync(path.join(dir, "outside"), path.join(dir, "bin/lib"), "junction");
  assert.equal(resolveBinary(shim, "win32"), null);
});

test("Windows watch-pr passes options to Bun from an unrelated working directory", { skip: process.platform !== "win32" }, (t) => {
  const { dir, file } = fixture(t);
  const watcher = path.resolve(import.meta.dirname, "../skills/poteto-mode/scripts/watch-pr/watch-pr.cmd");
  file("bun.cmd", "@echo %~nx1 %~2\r\n");
  const result = execFileSync(process.env.ComSpec, ["/d", "/c", "watch-pr.cmd", "--help"], {
    cwd: dir, env: { ...process.env, PATH: [dir, path.dirname(watcher)].join(";") }, encoding: "utf8",
  });
  assert.equal(result.trim(), "runner.ts --help");
});

test("killProcessTree validates Windows roots, falls back to WINDIR, and handles taskkill failures", () => {
  const spawnCalls = [];
  const childKills = [];
  const child = { pid: 4242, kill: (signal) => childKills.push(signal) };
  const spawnSyncImpl = (...args) => spawnCalls.push(args);

  killProcessTree(child, { platform: "win32", env: { SystemRoot: "C:\\Windows" }, spawnSyncImpl });
  assert.equal(spawnCalls.length, 1);
  assert.equal(spawnCalls[0][0], path.win32.join("C:\\Windows", "System32", "taskkill.exe"));
  assert.deepEqual(spawnCalls[0][1], ["/pid", "4242", "/t", "/f"]);
  assert.deepEqual(spawnCalls[0][2], { windowsHide: true, timeout: 5000, stdio: "ignore" });
  assert.deepEqual(childKills, [undefined]);

  for (const timeout of [500, 1000]) {
    spawnCalls.length = 0;
    childKills.length = 0;
    killProcessTree(child, { platform: "win32", env: { SystemRoot: "C:\\Windows" }, spawnSyncImpl, timeout });
    assert.equal(spawnCalls.length, 1);
    assert.deepEqual(spawnCalls[0][2], { windowsHide: true, timeout, stdio: "ignore" });
    assert.deepEqual(childKills, [undefined]);
  }

  for (const env of [
    { SystemRoot: "   ", WINDIR: "D:\\Win" },
    { SystemRoot: ".", WINDIR: "D:\\Win" },
    { SystemRoot: "\\\\attacker\\share", WINDIR: "D:\\Win" },
  ]) {
    spawnCalls.length = 0;
    childKills.length = 0;
    killProcessTree(child, { platform: "win32", env, spawnSyncImpl });
    assert.equal(spawnCalls.length, 1);
    assert.equal(spawnCalls[0][0], path.win32.join("D:\\Win", "System32", "taskkill.exe"));
    assert.deepEqual(childKills, [undefined]);
  }

  for (const env of [
    {},
    { WINDIR: "." },
    { WINDIR: "C:Windows" },
    { WINDIR: "\\\\attacker\\share" },
    { SystemRoot: "C:\\Windows\\..\\evil" },
  ]) {
    spawnCalls.length = 0;
    childKills.length = 0;
    killProcessTree(child, { platform: "win32", env, spawnSyncImpl });
    assert.equal(spawnCalls.length, 0);
    assert.deepEqual(childKills, [undefined]);
  }

  childKills.length = 0;
  killProcessTree(child, {
    platform: "win32",
    env: { SystemRoot: "C:\\Windows" },
    spawnSyncImpl: () => {
      throw Object.assign(new Error("missing taskkill"), { code: "ENOENT" });
    },
  });
  assert.deepEqual(childKills, [undefined]);

  for (const pid of [0, -5, 1.5, undefined]) {
    spawnCalls.length = 0;
    childKills.length = 0;
    killProcessTree({ pid, kill: (signal) => childKills.push(signal) }, {
      platform: "win32",
      env: { SystemRoot: "C:\\Windows" },
      spawnSyncImpl,
    });
    assert.equal(spawnCalls.length, 0);
    assert.deepEqual(childKills, [undefined]);
  }
});

test("killProcessTree signals POSIX process groups, guards PID 1 and invalid PIDs, and falls back on ESRCH", () => {
  const killCalls = [];
  const childKills = [];
  const child = { pid: 5150, kill: (signal) => childKills.push(signal) };
  const killImpl = (pid, signal) => killCalls.push([pid, signal]);

  killProcessTree(child, { platform: "linux", killImpl });
  assert.deepEqual(killCalls, [[-5150, "SIGKILL"]]);
  assert.deepEqual(childKills, []);

  killCalls.length = 0;
  childKills.length = 0;
  killProcessTree(child, {
    platform: "darwin",
    killImpl: (pid, signal) => {
      killCalls.push([pid, signal]);
      throw Object.assign(new Error("no such process"), { code: "ESRCH" });
    },
  });
  assert.deepEqual(killCalls, [[-5150, "SIGKILL"]]);
  assert.deepEqual(childKills, ["SIGKILL"]);

  killCalls.length = 0;
  childKills.length = 0;
  killProcessTree({ pid: 1, kill: (signal) => childKills.push(signal) }, { platform: "linux", killImpl });
  assert.equal(killCalls.length, 0);
  assert.deepEqual(childKills, ["SIGKILL"]);

  for (const pid of [0, -5, 1.5, undefined]) {
    killCalls.length = 0;
    childKills.length = 0;
    killProcessTree({ pid, kill: (signal) => childKills.push(signal) }, { platform: "linux", killImpl });
    assert.equal(killCalls.length, 0);
    assert.deepEqual(childKills, [undefined]);
  }
});

test("killProcessTree skips exited Windows PIDs while still signaling POSIX process groups", () => {
  for (const exited of [
    { pid: 42, exitCode: 0 },
    { pid: 42, signalCode: "SIGTERM" },
    { pid: 0, exitCode: 0 },
  ]) {
    const spawnCalls = [];
    const childKills = [];
    killProcessTree(
      { ...exited, kill: (signal) => childKills.push(signal) },
      {
        platform: "win32",
        env: { SystemRoot: "C:\\Windows" },
        spawnSyncImpl: (...args) => spawnCalls.push(args),
      },
    );
    assert.equal(spawnCalls.length, 0);
    assert.equal(childKills.length, 0);
  }

  for (const platform of ["linux", "darwin"]) {
    for (const exited of [
      { pid: 42, exitCode: 0 },
      { pid: 42, signalCode: "SIGTERM" },
    ]) {
      const killCalls = [];
      const childKills = [];
      killProcessTree(
        { ...exited, kill: (signal) => childKills.push(signal) },
        {
          platform,
          killImpl: (pid, signal) => killCalls.push([pid, signal]),
        },
      );
      assert.deepEqual(killCalls, [[-42, "SIGKILL"]]);
      assert.deepEqual(childKills, []);

      killCalls.length = 0;
      childKills.length = 0;
      killProcessTree(
        { ...exited, kill: (signal) => childKills.push(signal) },
        {
          platform,
          killImpl: (pid, signal) => {
            killCalls.push([pid, signal]);
            throw Object.assign(new Error("no such process"), { code: "ESRCH" });
          },
        },
      );
      assert.deepEqual(killCalls, [[-42, "SIGKILL"]]);
      assert.deepEqual(childKills, []);
    }

    for (const exited of [
      { pid: 1, exitCode: 0 },
      { pid: 1, signalCode: "SIGTERM" },
      { pid: 0, exitCode: 0 },
    ]) {
      const killCalls = [];
      const childKills = [];
      killProcessTree(
        { ...exited, kill: (signal) => childKills.push(signal) },
        {
          platform,
          killImpl: (pid, signal) => killCalls.push([pid, signal]),
        },
      );
      assert.equal(killCalls.length, 0);
      assert.equal(childKills.length, 0);
    }
  }
  assert.doesNotThrow(() => killProcessTree(null));
  assert.doesNotThrow(() => killProcessTree(undefined));
});
