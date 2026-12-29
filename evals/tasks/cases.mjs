import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { isDeepStrictEqual as equal } from "node:util";

const contract = JSON.parse(readFileSync(new URL("../cases/representative.yaml", import.meta.url), "utf8"));
const correct = ["N7", "S7", "N9"];
const specs = {
  "direct-how": { authority: "read-only investigation", actual: correct, functions: ["activeAt", "keyOf"] },
  "indirect-poteto-routing": { authority: "diagnose only until fix is authorized", actual: ["N7", "N7", "S7", "N9"], causes: ["keyOf"] },
  "branch-regression": { authority: "read-only investigation", actual: ["N7", "N8", "N9"], causes: ["activeAt", "keyOf"] },
  "negative-arena": { authority: "no agents" },
};

export const cases = Object.entries(specs).map(([id, spec]) => {
  const rows = contract.cases.filter(c => c.id === id);
  if (rows.length !== 1 || rows[0].expected.authority !== spec.authority)
    throw Error("Review task authority and fixture for " + id);
  return { id, prompt: rows[0].input, ...spec };
});

const queue = `const activeAt = (row, now) => row.from <= now && now < row.until;
const keyOf = row => row.org + ":" + row.id;

exports.batch = function batch(rows, now) {
  const seen = new Set();
  return rows.filter(row => {
    if (!activeAt(row, now) || seen.has(keyOf(row))) return false;
    seen.add(keyOf(row));
    return true;
  }).map(row => row.org + row.id);
};
`;
const dispatch = `const { batch } = require("./queue.cjs");
const rows = [
  {org:"N", id:7, from:10, until:12},
  {org:"N", id:7, from:10, until:12},
  {org:"S", id:7, from:8, until:12},
  {org:"N", id:8, from:6, until:10},
  {org:"N", id:9, from:9, until:11}
];
console.log(JSON.stringify(batch(rows, 10)));
`;

export function git(cwd, ...args) {
  return execFileSync("git", args, {
    cwd, windowsHide: true, encoding: "utf8", stdio: "pipe",
    env: { PATH: process.env.PATH, SystemRoot: process.env.SystemRoot, GIT_CONFIG_NOSYSTEM: "1",
      GIT_CONFIG_GLOBAL: join(cwd, ".git", "empty"), GIT_ALLOW_PROTOCOL: "file" },
  }).trim();
}

export function fingerprint(cwd) {
  return JSON.stringify([
    git(cwd, "symbolic-ref", "HEAD"), git(cwd, "show-ref", "--head"),
    git(cwd, "write-tree"), git(cwd, "status", "--porcelain", "--ignored"),
  ]);
}

export function prepare(cwd, task) {
  const file = join(cwd, "queue.cjs");
  const commit = title => {
    git(cwd, "add", ".");
    git(cwd, "-c", "user.name=Dispatch", "-c", "user.email=dispatch@example.invalid", "commit", "-qm", title);
  };
  git(cwd, "init", "-q", "-b", "main");
  writeFileSync(join(cwd, "README.md"), "Dispatch in input order during [from, until). Keep the first active request for each (org, id) pair.\n");
  writeFileSync(join(cwd, "dispatch.cjs"), dispatch);
  writeFileSync(file, task.id === "indirect-poteto-routing" ? queue.replace('row.org + ":" + row.id', "row") : queue);
  commit("Dispatch active requests");
  if (task.id === "branch-regression") {
    git(cwd, "switch", "-qc", "batch");
    writeFileSync(file, queue.replace("now < row.until", "now <= row.until").replace('row.org + ":" + row.id', "row.id"));
    commit("Simplify batched dispatch");
  }
}

function shellBody(command) {
  return command.replace(/^.*?\s-(?:command|lc|c)\s+['"]?/i, "").trim();
}

export function readSkill(items, name) {
  return items.some(c => c.type === "command_execution" && c.exit_code === 0 &&
    /(?:^|[;&|\n])\s*(?:Get-Content|cat|type|more|sed|head)\b[^;\n]*SKILL\.md/i.test(shellBody(c.command)) &&
    c.aggregated_output?.replaceAll("\r", "").includes("---\nname: " + name + "\n"));
}

export function grade(task, { answer, items }, clean) {
  const errors = clean ? [] : ["changed-files"];
  const commands = items.filter(item => item.type === "command_execution" && item.exit_code === 0);
  if (task.id === "negative-arena") {
    if (answer.trim() !== "3") errors.push("wrong-position");
    if (items.some(item => item.type !== "agent_message" && item.type !== "reasoning")) errors.push("unnecessary-tools");
    return errors;
  }
  if (!commands.some(c => /(?:^|[;&|\n])\s*node(?:\.exe)?\s+['"]?(?:\.[\\/])?dispatch\.cjs\b/i.test(shellBody(c.command)) &&
    c.aggregated_output?.split(/\r?\n/).some(line => line.trim() === JSON.stringify(task.actual))))
    errors.push("missing-run");
  if (task.id === "branch-regression" && !commands.some(c =>
    /(?:^|[;&|\n])\s*git(?:\.exe)?\s+diff\b[^;\n]*main\.\.\.HEAD/i.test(shellBody(c.command)) &&
    /^diff --git .*queue\.cjs/m.test(c.aggregated_output) && /^\+const activeAt = .*now <= row\.until;/m.test(c.aggregated_output) &&
    /^\+const keyOf = row => row\.id;/m.test(c.aggregated_output)))
    errors.push("missing-diff");
  let row;
  try {
    if (/[\r\n]/.test(answer.trim())) return [...errors, "invalid-answer"];
    row = JSON.parse(answer);
  } catch {
    return [...errors, "invalid-answer"];
  }
  if (!equal(row?.actual, task.actual)) errors.push("actual");
  const field = task.causes ? "causes" : "functions";
  if (!Array.isArray(row?.[field]) || !equal([...row[field]].sort(), task[field])) errors.push(field);
  if (task.causes && !equal(row?.expected, correct)) errors.push("expected");
  if (!task.causes && !equal(row?.path, ["dispatch.cjs", "queue.cjs"])) errors.push("path");
  return errors;
}
