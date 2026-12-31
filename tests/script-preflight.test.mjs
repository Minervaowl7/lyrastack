import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import test from "node:test";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const scripts = join(root, "skills", "poteto-mode", "scripts");

const windows = process.platform === "win32";
const gitExec = windows ? spawnSync("git", ["--exec-path"], { encoding: "utf8" }).stdout?.trim() : undefined;
const bash = gitExec ? resolve(gitExec, "../../../bin/bash.exe") : "";
const shell = { skip: windows && !existsSync(bash) && "Requires Git Bash" };
const command = (script, ...args) => windows ? [bash, [script, ...args]] : [script, args];

test("Codex package identity is consistent", () => {
  const packageJson = JSON.parse(readFileSync(join(scripts, "package.json"), "utf8"));
  const lock = readFileSync(join(scripts, "bun.lock"), "utf8");
  assert.equal(packageJson.name, "@lyrastack/poteto-mode-tools");
  assert.match(lock, /"name": "@lyrastack\/poteto-mode-tools"/);
  assert.doesNotMatch(lock, /@cursor-skill/);
});

test("missing Bun fails before dependency state is created", async () => {
  const fixture = mkdtempSync(join(tmpdir(), "pstack-bun-preflight-"));
  const emptyPath = join(fixture, "empty-path");
  const packageDir = join(fixture, "scripts");
  mkdirSync(emptyPath);
  mkdirSync(packageDir);
  writeFileSync(join(packageDir, "package.json"), "{}\n");
  writeFileSync(join(packageDir, "bun.lock"), "{}\n");
  const bootstrapUrl = pathToFileURL(join(scripts, "bootstrap.ts")).href;
  const source = `
    import { ensureDependenciesInstalled } from ${JSON.stringify(bootstrapUrl)};
    try {
      ensureDependenciesInstalled({ scriptsDirectory: ${JSON.stringify(packageDir)} });
    } catch (error) {
      process.stderr.write(String(error.message) + "\\n");
      process.exit(23);
    }
  `;
  const result = spawnSync(process.execPath, ["--input-type=module", "--eval", source], {
    env: { ...process.env, PATH: emptyPath },
    encoding: "utf8",
  });
  assert.equal(result.status, 23);
  assert.match(result.stderr, /^Bun is required to run lyrastack tools\./m);
  assert.equal(existsSync(join(packageDir, "node_modules")), false);
  rmSync(fixture, { recursive: true, force: true });
});

test("shell entry points declare their interpreter and fail closed", () => {
  const launcher = readFileSync(join(scripts, "watch-pr", "watch-pr"), "utf8");
  assert.match(launcher, /^#!\/bin\/sh\r?\n/);
  assert.match(launcher, /command -v bun[\s\S]*exit 127/);
  const log = readFileSync(join(root, "skills/show-me-your-work/scripts/log.sh"), "utf8");
  assert.match(log, /^#!\/usr\/bin\/env bash\r?\n/);
  assert.match(log, /log path must name a file[\s\S]*exit 1/);
});

test("tool launchers report the same missing Bun preflight", shell, (context) => {
  const fixture = mkdtempSync(join(tmpdir(), "pstack-bun-launchers-"));
  context.after(() => rmSync(fixture, { recursive: true, force: true }));
  for (const launcher of [
    join(scripts, "watch-pr", "watch-pr"),
  ]) {
    const result = spawnSync(...command(launcher, "--help"), {
      env: { ...process.env, PATH: fixture },
      encoding: "utf8",
    });
    assert.equal(result.status, 127);
    assert.equal(
      result.stderr,
      "Bun is required to run lyrastack tools. Install Bun and retry.\n"
    );
  }
  assert.deepEqual(readdirSync(fixture, { recursive: true }), []);
});

test("worktree audit contains no private transcript lookup or delete command", () => {
  const source = readFileSync(join(scripts, "worktree-audit.sh"), "utf8");
  assert.doesNotMatch(source, /\.cursor|agent-transcripts|rm\s+-rf/);
  assert.match(source, /LAST_TASK_USE/);
});

test("worktree audit holds local files, locked checkouts and failed inspections", shell, (context) => {
  const fixture = realpathSync.native(mkdtempSync(join(tmpdir(), "pstack-worktree-audit-")));
  context.after(() => rmSync(fixture, { recursive: true, force: true }));
  const repo = join(fixture, "repo with spaces");
  mkdirSync(repo);
  const git = (...args) => execFileSync("git", ["-C", repo, ...args], { encoding: "utf8" });
  git("init", "--initial-branch=main");
  git("-c", "user.name=Fixture", "-c", "user.email=fixture@example.invalid", "commit", "--no-gpg-sign", "--allow-empty", "-qm", "baseline");
  git("remote", "add", "origin", repo);
  git("update-ref", "refs/remotes/origin/main", "HEAD");
  git("config", "status.showUntrackedFiles", "no");
  writeFileSync(join(repo, ".git", "info", "exclude"), "*.ignored\n");

  const worktree = (name) => {
    const target = join(fixture, "worktrees with spaces", name);
    git("worktree", "add", "-q", "-b", name, target);
    return target;
  };
  const clean = worktree("clean");
  const active = worktree("active");
  const locked = worktree("locked");
  git("worktree", "lock", locked);
  const untracked = worktree("untracked");
  const ignored = worktree("ignored");
  writeFileSync(join(untracked, "notes.txt"), "personal notes\n");
  writeFileSync(join(ignored, "private.ignored"), "local settings\n");
  const missing = worktree("missing");
  rmSync(missing, { recursive: true, force: true });

  const before = git("worktree", "list", "--porcelain");
  const output = execFileSync(...command(join(scripts, "worktree-audit.sh"), active), {
    env: { ...process.env, PSTACK_SKIP_GITHUB: "1", GIT_ALLOW_PROTOCOL: "file" },
    encoding: "utf8",
  });
  const rows = output.trimEnd().split(/\r?\n/);
  const row = (target) => rows.find(line => line.endsWith("\t" + target.replaceAll("\\", "/")));
  assert.match(row(clean), /\tclean\t.*\tunknown\tneeds-task-check\t/);
  assert.match(row(active), /\thold-current\t/);
  assert.match(row(untracked), /\twip:1\t.*\thold-wip\t/);
  assert.match(row(ignored), /\twip:1\t.*\thold-wip\t/);
  assert.match(row(locked), /\thold-locked\t/);
  assert.match(row(missing), /\tunknown\tunknown\t.*\thold-unknown\t/);
  assert.equal(git("worktree", "list", "--porcelain"), before);
  assert.equal(existsSync(join(repo, ".git", "FETCH_HEAD")), false);
  assert.equal(readFileSync(join(untracked, "notes.txt"), "utf8"), "personal notes\n");
  assert.equal(readFileSync(join(ignored, "private.ignored"), "utf8"), "local settings\n");
});

test("decision log rejects a directory target without modifying it", shell, (context) => {
  const fixture = mkdtempSync(join(tmpdir(), "pstack-log-boundary-"));
  const script = join(root, "skills", "show-me-your-work", "scripts", "log.sh");
  context.after(() => rmSync(fixture, { recursive: true, force: true }));
  const before = readdirSync(fixture, { recursive: true });
  const result = spawnSync(...command(script, fixture, "phase", "decision", "why", "evidence", "result"), { encoding: "utf8" });
  const after = readdirSync(fixture, { recursive: true });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /log path must name a file/);
  assert.deepEqual(after, before);
});

test("retired orchestration CLI is replaced rather than left as a broken launcher", () => {
  assert.equal(existsSync(join(scripts, "orch")), false);
  const packageJson = JSON.parse(readFileSync(join(scripts, "package.json"), "utf8"));
  assert.doesNotMatch(JSON.stringify(packageJson.scripts), /\borch\b/);
});
