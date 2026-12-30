import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";

const script = path.resolve(import.meta.dirname, "../scripts/shortcuts.mjs");
const receiptName = "lyrastack-shortcuts.receipt.json";
const read = (file) => readFileSync(file, "utf8");

function fixture(t) {
  const home = realpathSync(mkdtempSync(path.join(tmpdir(), "lyra shortcuts ")));
  t.after(() => rmSync(home, { recursive: true, force: true, maxRetries: 4 }));
  const directory = path.join(home, "自定义 prompts");
  const invoke = (...args) => spawnSync(process.execPath, [script, ...args, "--json"], {
    cwd: home,
    encoding: "utf8",
    env: { ...process.env, HOME: home, USERPROFILE: home },
    windowsHide: true,
  });
  function run(action, ...args) {
    const result = invoke(action, "--prompts-dir", directory, ...args);
    assert.equal(result.status, 0, result.stderr);
    return JSON.parse(result.stdout).files;
  }
  return { home, directory, po: path.join(directory, "po.md"), receipt: path.join(directory, receiptName), run, invoke };
}

test("status and remove are safe before install and the default prompt honors the home directory", (t) => {
  const { home, directory, invoke, run } = fixture(t);
  assert.deepEqual(run("status"), [{ name: "po.md", status: "missing" }]);
  assert.deepEqual(run("remove"), []);
  assert.equal(existsSync(directory), false);
  const result = invoke("install");
  assert.equal(result.status, 0, result.stderr);
  const prompts = path.join(home, ".codex", "prompts");
  assert.deepEqual(readdirSync(prompts).sort(), [receiptName, "po.md"]);
  const data = read(path.join(prompts, "po.md"));
  assert.match(data, /^\$lyrastack:poteto-mode \$ARGUMENTS\n/);
  assert.match(data, /Managed by LyraStack/);
  assert.deepEqual(JSON.parse(read(path.join(prompts, receiptName))), {
    version: 1,
    files: { "po.md": createHash("sha256").update(data).digest("hex") },
  });
});

test("--all follows the bundled skills, keeps the alias and removes all owned files by default", (t) => {
  const { directory, receipt, run } = fixture(t);
  const skills = path.resolve(import.meta.dirname, "../skills");
  const names = readdirSync(skills).filter((name) => existsSync(path.join(skills, name, "SKILL.md")));
  run("install");
  const status = run("status", "--all");
  assert.equal(status.filter((entry) => entry.status === "missing").length, names.length);
  assert.equal(readdirSync(directory).length, 2);
  const installed = run("install", "--all");
  assert.deepEqual(installed.map((file) => file.name), ["po.md", ...names.map((name) => name + ".md")].sort());
  for (const name of names) {
    assert.ok(read(path.join(directory, name + ".md")).startsWith(`$lyrastack:${name} $ARGUMENTS\n`));
  }
  const original = read(receipt);
  assert.deepEqual(run("install", "--all"), installed);
  assert.deepEqual(run("status"), installed);
  assert.equal(read(receipt), original);
  assert.ok(run("remove").every((file) => file.status === "removed"));
  run("remove");
  assert.deepEqual(readdirSync(directory), []);
});

test("no receipt means no ownership, even for an identical prompt", (t) => {
  const { po, receipt, run } = fixture(t);
  run("install");
  const data = read(po);
  unlinkSync(receipt);
  for (const action of ["install", "remove"]) {
    assert.deepEqual(run(action), [{ name: "po.md", status: "conflict", skipped: true }]);
    assert.equal(read(po), data);
    assert.equal(existsSync(receipt), false);
  }
  assert.deepEqual(run("status"), [{ name: "po.md", status: "conflict" }]);
});

test("modified prompts survive install and remove while missing records are pruned on remove", (t) => {
  const { po, receipt, run, directory } = fixture(t);
  run("install", "--all");
  writeFileSync(po, "my prompt");
  unlinkSync(path.join(directory, "poteto-mode.md"));
  const original = read(receipt);
  assert.deepEqual(run("install"), [{ name: "po.md", status: "modified", skipped: true }]);
  assert.equal(read(receipt), original);
  assert.deepEqual(run("remove").find(({ name }) => name === "po.md"), {
    name: "po.md", status: "modified", skipped: true,
  });
  assert.equal(read(po), "my prompt");
  assert.deepEqual(Object.keys(JSON.parse(read(receipt)).files), ["po.md"]);
  assert.deepEqual(run("status"), [{ name: "po.md", status: "modified" }]);
  unlinkSync(po);
  assert.deepEqual(run("status"), [{ name: "po.md", status: "missing" }]);
  assert.equal(existsSync(receipt), true);
  run("remove");
  assert.deepEqual(readdirSync(directory), []);
});

test("install upgrades an older managed prompt only when it matches the receipt", (t) => {
  const { po, receipt, run } = fixture(t);
  run("install");
  const current = read(po);
  const old = current + "\nOld instructions\n";
  const hash = createHash("sha256").update(old).digest("hex");
  writeFileSync(po, old);
  writeFileSync(receipt, JSON.stringify({ version: 1, files: { "po.md": hash } }));
  assert.deepEqual(run("install"), [{ name: "po.md", status: "installed" }]);
  assert.equal(read(po), current);
  assert.equal(JSON.parse(read(receipt)).files["po.md"], createHash("sha256").update(current).digest("hex"));
  writeFileSync(po, old);
  assert.equal(run("install")[0].status, "modified");
  assert.equal(read(po), old);
});

test("malformed and forged receipts cannot authorize removal", (t) => {
  const { directory, po, receipt, invoke } = fixture(t);
  mkdirSync(directory);
  writeFileSync(po, "user data");
  const hash = createHash("sha256").update("user data").digest("hex");
  for (const data of ["{", JSON.stringify({ version: 1, files: { "../po.md": hash } }),
    JSON.stringify({ version: 1, files: { "po.md": hash } })]) {
    writeFileSync(receipt, data);
    assert.equal(invoke("remove", "--prompts-dir", directory).status, 1);
    assert.equal(read(receipt), data);
    assert.equal(read(po), "user data");
  }
});

test("rejects traversal and linked directories including linked ancestors", (t) => {
  const { home, directory, invoke } = fixture(t);
  const outside = path.join(home, "outside");
  mkdirSync(outside);
  symlinkSync(outside, directory, "junction");
  for (const target of ["other/../outside", "other\\..\\outside", directory, path.join(directory, "child")]) {
    assert.equal(invoke("install", "--prompts-dir", target).status, 1, target);
  }
  assert.deepEqual(readdirSync(outside), []);
});

test("a linked shortcut or receipt fails before writing any files", (t) => {
  const { directory, home, invoke, po, receipt } = fixture(t);
  mkdirSync(directory);
  const userFile = path.join(home, "user.md");
  writeFileSync(userFile, "user data");
  for (const file of [po, receipt]) {
    try {
      symlinkSync(userFile, file, "file");
    } catch (error) {
      if (error.code === "EPERM") return t.skip("File symlinks require Windows Developer Mode or elevated rights");
      throw error;
    }
    for (const action of ["status", "remove", "install"]) {
      assert.equal(invoke(action, "--all", "--prompts-dir", directory).status, 1);
      assert.deepEqual(readdirSync(directory), [path.basename(file)]);
      assert.equal(read(userFile), "user data");
    }
    unlinkSync(file);
  }
});

test("installation resumes after the first prompt write without claiming unrelated files", (t) => {
  const { directory, run, po, receipt } = fixture(t);
  const interrupt = `
    import fs from "node:fs";
    import { syncBuiltinESMExports } from "node:module";
    const write = fs.writeFileSync;
    fs.writeFileSync = (file, ...args) => {
      write(file, ...args);
      if (file.endsWith("po.md")) process.exit(77);
    };
    syncBuiltinESMExports();
  `;
  const result = spawnSync(process.execPath, [
    "--import", "data:text/javascript," + encodeURIComponent(interrupt), script, "install", "--prompts-dir", directory,
  ]);
  assert.equal(result.status, 77);
  const before = read(po);
  assert.deepEqual(run("install"), [{ name: "po.md", status: "installed" }]);
  assert.equal(read(po), before);
  assert.equal(JSON.parse(read(receipt)).files["po.md"], createHash("sha256").update(before).digest("hex"));
});

test("default prompts allow a redirected home directory", (t) => {
  const { home, directory } = fixture(t);
  const redirect = path.join(home, "redirect");
  mkdirSync(directory);
  symlinkSync(directory, redirect, "junction");
  const install = () => spawnSync(process.execPath, [script, "install"], {
    encoding: "utf8", env: { ...process.env, HOME: redirect, USERPROFILE: redirect },
  });
  const result = install();
  assert.equal(result.status, 0, result.stderr);
  assert.ok(existsSync(path.join(directory, ".codex/prompts/po.md")));
});

test("Windows installation retries a transient sharing violation", { skip: process.platform !== "win32" }, (t) => {
  const { directory, run } = fixture(t);
  const busy = `
    import fs from "node:fs";
    import { syncBuiltinESMExports } from "node:module";
    const rename = fs.renameSync;
    let first = true;
    fs.renameSync = (...args) => {
      if (!first) return rename(...args);
      first = false;
      throw Object.assign(new Error("busy"), { code: "EBUSY" });
    };
    syncBuiltinESMExports();
  `;
  const result = spawnSync(process.execPath, [
    "--import", "data:text/javascript," + encodeURIComponent(busy), script, "install", "--prompts-dir", directory,
  ], { encoding: "utf8" });
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(run("status"), [{ name: "po.md", status: "installed" }]);
});

test("install completes a managed upgrade interrupted before receipt refresh", (t) => {
  const { po, receipt, run } = fixture(t);
  run("install");
  const prior = JSON.parse(read(receipt));
  prior.files["po.md"] = createHash("sha256").update("older managed version").digest("hex");
  writeFileSync(receipt, JSON.stringify(prior));
  assert.deepEqual(run("install"), [{ name: "po.md", status: "installed" }]);
  assert.equal(JSON.parse(read(receipt)).files["po.md"], createHash("sha256").update(read(po)).digest("hex"));
});
