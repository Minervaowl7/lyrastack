import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const playbook = (name) => fs.readFile(path.join(root, "skills/poteto-mode/playbooks", name + ".md"), "utf8");

test("planning stops before execution and does not prescribe a fixed swarm or schedule", async () => {
  const plan = await playbook("multi-phase-plan");
  assert.match(plan, /do not implement/i);
  assert.match(plan, /unit, live, and perf/i);
  assert.match(plan, /interaction.*review.*before merge/i);
  assert.doesNotMatch(plan, /\b(?:ten|10) (?:live )?lanes\b|\bLane 10\b|\bhourly audit\b/i);
});

test("PR preparation isolates writers without discarding local edits", async () => {
  const pr = await playbook("opening-a-pr");
  assert.match(pr, /worktree/i);
  assert.match(pr, /draft: false/);
  assert.doesNotMatch(pr, /\bgit\s+reset\s+--hard\b/);
});

test("Babysit uses one-shot status for checks and preserves the queue on rearm", async () => {
  const babysit = await playbook("babysit");
  assert.match(babysit, /`check`.*--status-only/);
  assert.match(babysit, /--queued-stack --stack-prs/);
  assert.match(babysit, /WAITING.*merge-queue/);
  for (const launcher of ["watch-pr", "watch-pr.cmd"]) {
    const file = `scripts/watch-pr/${launcher}`;
    assert.ok(babysit.replaceAll("\\", "/").includes("`" + file + "`"));
    await fs.access(path.join(root, "skills/poteto-mode", file));
  }
});

const windows = process.platform === "win32";
const gitExec = windows ? spawnSync("git", ["--exec-path"], { encoding: "utf8" }).stdout?.trim() : undefined;
const bash = gitExec ? path.resolve(gitExec, "../../../bin/bash.exe") : "";
const shell = { skip: windows && !existsSync(bash) && "Requires Git Bash" };
const command = (script, ...args) => windows ? [bash, [script, ...args]] : [script, args];

test("decision log initializes an empty file and preserves prior rows on append", shell, async (context) => {
  const temporary = await fs.mkdtemp(path.join(os.tmpdir(), "pstack-log-refresh-"));
  context.after(() => fs.rm(temporary, { recursive: true, force: true }));
  const log = path.join(temporary, "decisions.tsv");
  const script = path.join(root, "skills/show-me-your-work/scripts/log.sh");
  await fs.writeFile(log, "");
  const first = spawnSync(...command(script, log, "start", "first", "reason", "artifact", "passed"), { encoding: "utf8" });
  assert.equal(first.status, 0, first.stderr);
  const original = await fs.readFile(log, "utf8");
  assert.equal(original.split("\n").filter(Boolean).length, 2);
  assert.equal(original.split("\n")[0], "ts\tphase\tdecision\twhy\tevidence\tresult");
  const next = spawnSync(...command(script, log, "check", "=unsafe\tcell", "line\nbreak here", "artifact", "passed"), { encoding: "utf8" });
  assert.equal(next.status, 0, next.stderr);
  const current = await fs.readFile(log, "utf8");
  assert.equal(current.startsWith(original), true);
  assert.equal(current.split("\n").filter(Boolean).length, 3);
  assert.match(current, /'\=unsafe cell\tline break here\tartifact\tpassed/);
});

test("refresh ledger pins every source addition, change and deletion", async () => {
  const map = JSON.parse(await fs.readFile(path.join(root, "compatibility/pstack-map.json"), "utf8"));
  const previous = new Map(map.refresh.fromFiles.map((entry) => [entry.path, entry.sha256]));
  const lock = JSON.parse(await fs.readFile(path.join(root, "upstream.lock.json"), "utf8"));
  const current = new Map(lock.files.map((entry) => [entry.path, entry.sha256]));
  const changed = [...current].filter(([name, hash]) => previous.get(name) !== hash);
  const deleted = [...previous].filter(([name]) => !current.has(name));
  assert.equal(changed.length, 102);
  assert.equal(deleted.length, 0);
  assert.deepEqual(new Set(map.refreshDecisions.map((entry) => entry.path)), new Set([...changed, ...deleted].map(([name]) => name)));
  const additions = map.refreshDecisions.filter((entry) => entry.kind === "added").map((entry) => entry.path);
  assert.equal(additions.length, 89);
  assert.ok(additions.includes("skills/no-prose/SKILL.md"));
  assert.ok(additions.includes("skills/statechart/scripts/lean/Extract.lean"));
  assert.equal(additions.filter((name) => name.startsWith("skills/statechart/")).length, 88);
  for (const decision of map.refreshDecisions) {
    assert.equal(decision.oldSha256, previous.get(decision.path) ?? null);
    assert.equal(decision.newSha256, current.get(decision.path) ?? null);
  }
});
