import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import {
  existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, truncateSync, writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";

const panel = path.resolve(import.meta.dirname, "../scripts/panel-cli.mjs");
const drivers = [
  ["kimi-code", "kimi-code/k3.1-pro"],
  ["kimi-code-k3.2-flash-max", "kimi-code/k3.2-flash", "max"],
  ["agy-neon", "gemini-4-neon-high"],
  ["agy-helium", "gemini-helium-medium"],
];

function fixture(t) {
  const home = mkdtempSync(path.join(tmpdir(), "panel contracts "));
  t.after(() => rmSync(home, { recursive: true, force: true, maxRetries: 5 }));
  const repo = path.join(home, "repo");
  mkdirSync(repo);
  const file = (name, text) => writeFileSync(path.join(repo, name), text);
  const git = (...args) => execFileSync("git", args, { cwd: repo, stdio: "ignore" });
  const environment = {
    ...process.env, HOME: home, USERPROFILE: home, PATH: home + path.delimiter + process.env.PATH,
    HTTP_PROXY: "http://127.0.0.1:5000", HTTPS_PROXY: "http://127.0.0.1:5001", NO_PROXY: "localhost",
    http_proxy: "http://127.0.0.1:5000", https_proxy: "http://127.0.0.1:5001", no_proxy: "localhost",
    NODE_EXTRA_CA_CERTS: path.join(home, "test.pem"), SSL_CERT_FILE: path.join(home, "test.pem"),
    XDG_CONFIG_HOME: home, XDG_CACHE_HOME: home, PATHEXT: ".EXE;.CMD;.BAT",
    ComSpec: process.env.ComSpec ?? "cmd.exe", TEST_API_SECRET: "private",
    KIMI_CODE_HOME: home, KIMI_API_KEY: "test-key", KIMI_MODEL_THINKING_EFFORT: "low",
  };
  writeFileSync(environment.SSL_CERT_FILE, "");
  for (const name of ["agy", "kimi"]) {
    const script = name + ".mjs";
    writeFileSync(path.join(home, script), `#!/usr/bin/env node
import { existsSync, readFileSync, writeFileSync } from "node:fs";
const input = readFileSync(0, "utf8");
const agy = process.argv[2] === "--model";
const prompt = agy ? JSON.parse(input).message.content : input;
if (prompt === "clipped") {
  console.error("x".repeat(2500) + " Bearer hiddenToken last message");
  process.exitCode = 7;
} else if (prompt === "fail") {
  console.error("discard".repeat(400));
  console.error("access denied\\x1b[31m sk-abcdefgh123 Bearer fakeToken Basic fakeCredential");
  console.error("FOO_API_KEY=private BAR_SECRET=private FOO_PASSWORD=private MY_TOKEN=private");
  console.error("AIzaabcdefgh123 ghp_abcdefgh123 github_pat_abcdefgh123 Authorization: private");
  process.exitCode = 7;
} else {
  const read = name => existsSync(name) ? readFileSync(name, "utf8") : null;
  const files = ["source", "staged", "added", "deleted", "new", "ignored", "link/secret", "node_modules/hidden"];
  const response = JSON.stringify({
    args: process.argv.slice(2), env: process.env, files: files.map(read), git: existsSync(".git"), prompt,
  });
  writeFileSync("source", "provider edit");
  if (agy) {
    console.log("warning\\n\\n{bad json");
    console.log(JSON.stringify({ event: "result", result: { status: "SUCCESS", response } }));
  } else console.log(response);
}
`, { mode: 0o755 });
    if (process.platform === "win32")
      writeFileSync(path.join(home, name + ".cmd"), 'node "%~dp0' + script + '" %*');
    else symlinkSync(script, path.join(home, name));
  }
  function call(id, args = ["--execute"], input = "review") {
    const result = spawnSync(process.execPath, [panel, id, "--repo", repo, "--receipt", ...args], {
      input, env: environment, encoding: "utf8", timeout: 60000,
    });
    assert.ok(result.stdout, result.error?.message ?? result.stderr);
    const receipt = JSON.parse(result.stdout);
    assert.equal(result.status, receipt.status === "ok" ? 0 : 1);
    return receipt;
  }
  function answer(...args) {
    const r = call(...args);
    assert.equal(r.status, "ok", JSON.stringify(r));
    assert.equal(readFileSync(path.join(repo, "source"), "utf8"), "wip");
    return JSON.parse(r.answer);
  }
  file("source", "wip");
  mkdirSync(path.join(repo, "node_modules"));
  file("node_modules/hidden", "private");
  writeFileSync(path.join(home, "secret"), "private");
  symlinkSync(home, path.join(repo, "link"), "junction");
  return { repo, home, file, git, call, answer, environment };
}

for (const [id, model, effort] of drivers) {
  test(id + " preserves isolation and driver arguments across repository states", (t) => {
    const { file, repo, git, call, answer, environment } = fixture(t);
    const plain = answer(id);
    assert.equal(plain.git, false);
    assert.deepEqual(plain.files, ["wip", null, null, null, null, null, null, null]);
    const head = ["--execute", "--committed-only"];
    assert.equal(call(id, head).code, "SNAPSHOT_ERROR");
    const kimi = id.startsWith("kimi");
    assert.deepEqual(plain.args, kimi ? ["-m", model, "-p", "--stdin", "--output-format", "text"] : [
      "--model", model, "--mode", "plan", "--disable-slash-commands",
      "--input-format", "stream-json", "--output-format", "stream-json",
    ]);
    const env = plain.env;
    for (const key of ["HTTP_PROXY", "HTTPS_PROXY", "NO_PROXY", "http_proxy", "https_proxy", "no_proxy",
      "NODE_EXTRA_CA_CERTS", "SSL_CERT_FILE", "XDG_CONFIG_HOME", "XDG_CACHE_HOME", "ComSpec", "PATHEXT"]) {
      const actual = process.platform === "win32" ? Object.keys(env).find(k => k.toLowerCase() === key.toLowerCase()) : key;
      assert.equal(env[actual], environment[key], key);
    }
    assert.equal(env.TEST_API_SECRET, undefined);
    assert.equal(env.KIMI_API_KEY, kimi ? "test-key" : undefined);
    assert.equal(env.KIMI_CODE_HOME, kimi ? environment.HOME : undefined);
    assert.equal(env.KIMI_MODEL_THINKING_EFFORT, effort);
    const failed = call(id, ["--execute"], "fail");
    assert.equal(failed.code, "PROVIDER_ERROR");
    assert.match(failed.diagnostic, /access denied/);
    assert.doesNotMatch(failed.diagnostic, /private|fake|abcdefgh|[\p{Cc}]/u);
    assert.ok(Buffer.byteLength(failed.diagnostic) <= 2048);
    git("init", "--quiet");
    file(".gitignore", "ignored\n");
    file("ignored", "hidden");
    assert.deepEqual(answer(id).files, plain.files);
    assert.equal(call(id, head).code, "SNAPSHOT_ERROR");
    for (const name of ["source", "staged", "deleted"]) file(name, "base");
    git("add", "source", "staged", "deleted", ".gitignore");
    git("-c", "user.name=Fixture", "-c", "user.email=test@example.invalid", "-c", "commit.gpgSign=false",
      "commit", "-qm", "base");
    file("staged", "index");
    file("added", "added");
    git("add", "staged", "added");
    file("source", "wip");
    file("new", "new");
    rmSync(path.join(repo, "deleted"));
    const snapshot = answer(id);
    assert.equal(snapshot.git, true);
    assert.deepEqual(snapshot.files, ["wip", "index", "added", null, "new", null, null, null]);
    assert.deepEqual(answer(id, head).files, ["base", "base", null, "base", null, null, null, null]);
    assert.equal(existsSync(path.join(repo, "deleted")), false);
  });
}

test("clipping a long diagnostic preserves the message without revealing credentials", (t) => {
  const { call } = fixture(t);
  const clipped = call("kimi-code", ["--execute"], "clipped");
  assert.match(clipped.diagnostic, /last message/);
  assert.doesNotMatch(clipped.diagnostic, /hiddenToken/);
});

test("invalid requests and excessive snapshots fail before provider execution", (t) => {
  const { call, repo, home } = fixture(t);
  for (const id of ["unknown", "dsh-crew-x", "constructor", "kimi-code;echo"])
    assert.equal(call(id).code, "INVALID_ARGUMENTS");
  for (const args of [[], ["--execute", "--yolo"], ["--execute", "extra"], ["--execute", "--timeout-ms", "-1"]])
    assert.equal(call("kimi-code", args).code, "INVALID_ARGUMENTS");
  mkdirSync(path.join(home, ".lyrastack"));
  writeFileSync(path.join(home, ".lyrastack/config.json"),
    JSON.stringify({ version: 1, roles: {}, providers: { "agy-neon": { model: "local-model" } } }));
  assert.equal(call("agy-neon").model, "local-model");
  truncateSync(path.join(repo, "source"), 64 * 1024 * 1024 + 1);
  assert.equal(call("kimi-code").code, "SNAPSHOT_ERROR");
});

test("plain Windows batch launchers preserve spaces and literal stdin", { skip: process.platform !== "win32" }, (t) => {
  const { home, answer } = fixture(t);
  rmSync(path.join(home, "agy.cmd"));
  writeFileSync(path.join(home, "agy.bat"), '@echo off\r\n@node "%~dp0agy.mjs" %*\r\n');
  const result = answer("agy-neon", ["--execute"], "a & b");
  assert.equal(result.prompt, "a & b");
  assert.deepEqual(result.args.slice(0, 2), ["--model", "gemini-4-neon-high"]);
});

test("a tracked directory can become a file in the working copy", (t) => {
  const { repo, file, git, answer } = fixture(t);
  mkdirSync(path.join(repo, "added"));
  file("added/old", "committed");
  git("init", "--quiet");
  git("add", "source", "added/old");
  git("-c", "user.name=Fixture", "-c", "user.email=test@example.invalid", "-c", "commit.gpgSign=false",
    "commit", "-qm", "base");
  rmSync(path.join(repo, "added"), { recursive: true });
  file("added", "replacement");
  assert.equal(answer("kimi-code").files[2], "replacement");
});
