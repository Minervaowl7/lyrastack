#!/usr/bin/env node

import { createHash, randomUUID } from "node:crypto";
import {
  lstatSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { homedir, tmpdir } from "node:os";
import path from "node:path";
import { isDeepStrictEqual, parseArgs } from "node:util";

const receiptName = "lyrastack-shortcuts.receipt.json";
const digest = (data) => createHash("sha256").update(data).digest("hex");
const policy = "Modified and unowned prompts are skipped. Modified prompts stay in the receipt until removed or restored.";

function prompt(name) {
  const skill = name === "po.md" ? "poteto-mode" : name.slice(0, -3);
  return `$lyrastack:${skill} $ARGUMENTS\n\n<!-- Managed by LyraStack -->\n`;
}

function promptsDirectory(input) {
  const home = process.env.HOME || process.env.USERPROFILE || homedir();
  const raw = input ?? path.join(home, ".codex", "prompts");
  if (!raw.trim() || raw.split(/[\\/]/).includes("..")) throw new Error("Invalid prompts directory");
  const directory = path.resolve(raw);
  const roots = [path.resolve(home), path.resolve(tmpdir())];
  if (process.platform === "darwin") roots.push("/var", "/tmp");
  for (let current = directory; current !== path.dirname(current); current = path.dirname(current)) {
    if (current !== directory && roots.some((root) => path.relative(root, current) === "")) break;
    const stats = lstatSync(current, { throwIfNoEntry: false });
    if (stats && !stats.isDirectory()) throw new Error("Expected a directory without symbolic links");
  }
  return directory;
}

function readFile(file) {
  const stats = lstatSync(file, { throwIfNoEntry: false });
  if (!stats) return;
  if (!stats.isFile()) throw new Error(`Expected a regular file without symbolic links: ${path.basename(file)}`);
  return readFileSync(file);
}

function readReceipt(file) {
  const data = readFile(file);
  if (!data) return;
  const receipt = JSON.parse(data);
  if (
    receipt?.version !== 1 ||
    Object.keys(receipt).length !== 2 ||
    !receipt.files ||
    typeof receipt.files !== "object" ||
    Array.isArray(receipt.files) ||
    Object.entries(receipt.files).some(
      ([name, hash]) => !/^[a-z0-9-]+\.md$/.test(name) || typeof hash !== "string" || !/^[a-f0-9]{64}$/.test(hash),
    )
  )
    throw new Error("Invalid LyraStack shortcuts receipt");
  return receipt.files;
}

function replaceFile(file, data) {
  const temp = `${file}.${randomUUID()}.tmp`;
  writeFileSync(temp, data, { flag: "wx" });
  for (let attempt = 0; ; attempt++) {
    try {
      return renameSync(temp, file);
    } catch (error) {
      if (process.platform !== "win32" || !["EPERM", "EBUSY", "EACCES"].includes(error.code) || attempt >= 7) {
        unlinkSync(temp);
        throw error;
      }
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 4 * 2 ** attempt);
    }
  }
}

function shortcuts(action, directory, all) {
  const receipt = path.join(directory, receiptName);
  const original = readReceipt(receipt);
  const owned = { ...original };
  const names = new Set(action === "install" ? [] : Object.keys(owned));
  names.add("po.md");
  if (all) {
    const skills = path.resolve(import.meta.dirname, "../skills");
    for (const entry of readdirSync(skills, { withFileTypes: true })) {
      if (!entry.isDirectory() || !/^[a-z0-9-]+$/.test(entry.name)) continue;
      if (lstatSync(path.join(skills, entry.name, "SKILL.md"), { throwIfNoEntry: false })?.isFile())
        names.add(entry.name + ".md");
    }
  }

  const files = [...names].sort().map((name) => {
    const data = readFile(path.join(directory, name));
    if (!data) return { name, status: "missing" };
    if (!owned[name]) return { name, status: "conflict" };
    if (digest(data) !== owned[name]) {
      if (action !== "install" || !data.equals(Buffer.from(prompt(name)))) return { name, status: "modified" };
      owned[name] = digest(data);
    }
    if (!data.includes("<!-- Managed by LyraStack -->")) throw new Error(`Missing ownership marker: ${name}`);
    return { name, status: "installed" };
  });
  if (action === "status") return files;
  let saved = original ?? {};
  function saveReceipt() {
    if (isDeepStrictEqual(saved, owned)) return;
    replaceFile(receipt, JSON.stringify({ version: 1, files: owned }, null, 2) + "\n");
    saved = { ...owned };
  }
  if (action === "install") {
    mkdirSync(directory, { recursive: true });
    for (const { name, status } of files) {
      if (status === "missing") owned[name] = digest(prompt(name));
    }
    saveReceipt();
  }
  for (const file of files) {
    const target = path.join(directory, file.name);
    if (file.status === "modified" || file.status === "conflict") {
      file.skipped = true;
    } else if (action === "install") {
      const data = prompt(file.name);
      const hash = digest(data);
      if (file.status === "missing") writeFileSync(target, data, { flag: "wx" });
      else if (hash !== owned[file.name]) replaceFile(target, data);
      owned[file.name] = hash;
      file.status = "installed";
    } else {
      if (file.status === "installed") {
        unlinkSync(target);
        file.status = "removed";
      }
      delete owned[file.name];
    }
  }
  if (!Object.keys(owned).length) {
    if (original) unlinkSync(receipt);
  } else saveReceipt();
  return action === "remove" ? files.filter((file) => file.status !== "missing" || original?.[file.name]) : files;
}

try {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: { "prompts-dir": { type: "string" }, all: { type: "boolean" }, json: { type: "boolean" } },
  });
  const [action] = positionals;
  if (positionals.length !== 1 || !["install", "status", "remove"].includes(action))
    throw new Error("Usage: node scripts/shortcuts.mjs install|status|remove [--prompts-dir <dir>] [--all] [--json]");
  const files = shortcuts(action, promptsDirectory(values["prompts-dir"]), values.all);
  if (values.json) console.log(JSON.stringify({ action, files, policy }));
  else {
    for (const { name, status, skipped } of files) console.log(`${name}: ${status}${skipped ? " (skipped)" : ""}`);
    console.log(policy);
  }
} catch (error) {
  console.error(process.argv.includes("--json") ? JSON.stringify({ error: error.message }) : error.message);
  process.exitCode = 1;
}
