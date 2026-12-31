import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath, pathToFileURL } from "node:url";

const script = fileURLToPath(new URL("../scripts/panel-cli.mjs", import.meta.url));
const prompt = "核查 & whoami $(echo nope) | --auto\n'quoted'";

function fixture(t) {
  const dir = mkdtempSync(path.join(tmpdir(), "lyra 中文 "));
  t.after(() => rmSync(dir, { recursive: true, force: true, maxRetries: 3 }));
  const git = (...args) => execFileSync("git", args, {
    cwd: dir, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"],
  }).trim();
  git("init", "--quiet");
  const source = path.join(dir, "source.txt");
  writeFileSync(source, "committed");
  git("add", "source.txt");
  const commit = () => git(
    "-c",
    "user.name=test",
    "-c",
    "user.email=test@example.invalid",
    "-c",
    "commit.gpgSign=false",
    "commit",
    "-m",
    "fixture",
  );
  commit();
  writeFileSync(source, "unsaved");
  const bin = path.join(dir, "node_modules", "@moonshot-ai", "kimi-code", "dist");
  mkdirSync(bin, { recursive: true });
  writeFileSync(
    path.join(bin, "main.mjs"),
    `
    import { existsSync, readFileSync, writeFileSync } from "node:fs";
    import { execFileSync } from "node:child_process";
    const git = (...args) => execFileSync("git", args, {encoding:"utf8"}).trim();
    const prompt = readFileSync(0,"utf8");
    if (existsSync("personal.txt")) throw Error("globally ignored file in snapshot");
    if (process.env.GIT_INDEX_FILE || process.env.GIT_ALTERNATE_OBJECT_DIRECTORIES ||
        existsSync(".git/objects/info/alternates")) throw Error("review Git data leaked");
    const snapshot = {
      cwd:process.cwd(), args:process.argv.slice(2), prompt,
      effort:process.env.KIMI_MODEL_THINKING_EFFORT,
      secret:process.env.TEST_API_SECRET,
      content:readFileSync("source.txt","utf8"),
      ref:git("rev-parse","--abbrev-ref","HEAD"), remotes:git("remote"),
      history:git("rev-list","--count","HEAD"),
      sourceLogs:existsSync(".git/logs/HEAD") || existsSync(".git/FETCH_HEAD")
    };
    writeFileSync("source.txt","provider change");
    if (prompt.startsWith("diagnostic ")) { console.error(prompt); process.exit(7); }
    if (prompt === "fail") { console.error("access denied: Bearer sensitive-error"); process.exit(7); }
    if (prompt === "hang") setInterval(()=>{}, 1000);
    console.log(JSON.stringify(snapshot));
  `,
  );
  if (process.platform !== "win32")
    writeFileSync(path.join(dir, "kimi"), "#!/usr/bin/env node\nimport('./node_modules/@moonshot-ai/kimi-code/dist/main.mjs');\n", { mode: 0o755 });
  const invoke = (args, input = prompt, repo = dir, gitConfig = {}) =>
    spawnSync(process.execPath, [script, ...args, "--repo", repo], {
      input,
      encoding: "utf8",
      timeout: 25000,
      env: {
        ...process.env,
        PATH: dir + path.delimiter + process.env.PATH,
        HOME: dir, USERPROFILE: dir,
        TEST_API_SECRET: "dummy",
        KIMI_MODEL_THINKING_EFFORT: "low",
        ...gitConfig,
      },
    });
  return { invoke, source, dir, git, commit };
}

test("Kimi uses a detached snapshot and sends literal stdin to the pinned model", (t) => {
  const { invoke, source } = fixture(t);
  for (const [key, model, effort] of [
    ["kimi-code", "kimi-code/k3.1-pro", undefined],
    ["kimi-code-k3.2-flash-max", "kimi-code/k3.2-flash", "max"],
  ]) {
    const result = invoke([key, "--execute"]);
    assert.equal(result.status, 0, result.stderr);
    const { cwd, ...data } = JSON.parse(result.stdout);
    assert.deepEqual(data, {
      args: ["-m", model, "-p", "--stdin", "--output-format", "text"],
      prompt,
      content: "unsaved",
      ref: "HEAD",
      remotes: "",
      history: "1",
      sourceLogs: false,
      ...(effort ? { effort } : {}),
    });
    assert.equal(existsSync(cwd), false);
    assert.equal(readFileSync(source, "utf8"), "unsaved");
    const head = invoke([key, "--execute", "--committed-only"]);
    assert.equal(JSON.parse(head.stdout).content, "committed");
  }
});

test("invalid requests never dispatch, timeout and provider failure never yield an answer", (t) => {
  const { invoke, source } = fixture(t);
  for (const [args, input, error] of [
    [["kimi-code"], prompt, /expected a panel route/],
    [["other", "--execute"], prompt, /expected a panel route/],
    [["kimi-code", "--execute"], "  ", /invalid prompt/],
    [["kimi-code", "--execute"], "fail", /access denied/],
    [["kimi-code", "--execute", "--timeout-ms", "200"], "hang", /timed out/],
  ]) {
    const result = invoke(args, input);
    assert.equal(result.status, 1);
    assert.equal(result.stdout, "");
    assert.match(result.stderr, error);
    assert.doesNotMatch(result.stderr, /sensitive-error/);
    assert.equal(readFileSync(source, "utf8"), "unsaved");
  }
});

test("Kimi receipts separate requested model from evidence and redact failed outputs", (t) => {
  const { invoke } = fixture(t);
  const args = ["kimi-code-k3.2-flash-max", "--execute", "--receipt"];
  const result = invoke(args, '{"model":"spoofed"}');
  assert.equal(result.status, 0, result.stderr);
  const { durationMs, answer, scope, ...receipt } = JSON.parse(result.stdout);
  assert.ok(Number.isInteger(durationMs) && durationMs > 0);
  assert.equal(JSON.parse(answer).prompt, '{"model":"spoofed"}');
  assert.equal(scope.mode, "snapshot");
  assert.equal(scope.sha256, null);
  assert.deepEqual(receipt, {
    provider: "kimi-code-k3.2-flash-max",
    model: "kimi-code/k3.2-flash", effort: "max", status: "ok", reportedModel: null, modelEvidence: "pinned_only",
  });
  for (const [input, code] of [["fail", "PROVIDER_ERROR"], ["hang", "TIMEOUT"]]) {
    const r = invoke(input === "hang" ? [...args, "--timeout-ms", "200"] : args, input);
    assert.equal(r.status, 1);
    assert.equal(r.stderr, "");
    assert.doesNotMatch(r.stdout, /sensitive-error|source.txt/);
    const error = JSON.parse(r.stdout);
    assert.equal(error.status, "error");
    assert.equal(error.code, code);
    if (input === "fail") assert.match(error.diagnostic, /access denied/);
    else assert.equal(error.diagnostic, null);
    assert.equal(error.answer, null);
    assert.equal(error.reportedModel, null);
  }
});

test("--base sends the merge-base diff through the actual snapshot without changing the source", (t) => {
  const { dir, source, git, commit, invoke } = fixture(t);
  const file = (name, content) => writeFileSync(path.join(dir, name), content);
  file(".gitignore", "/kimi\n/ignored\n");
  file("removed", "previous text\n");
  git("add", ".gitignore", "removed");
  commit();
  const mergeBase = git("rev-parse", "HEAD");
  git("checkout", "-qb", "target");
  file("upstream", "excluded upstream change\n");
  git("add", "upstream");
  commit();
  const base = git("rev-parse", "HEAD");
  git("checkout", "-qb", "topic", mergeBase);
  git("rm", "removed");
  file("source.txt", "branch text\n");
  file("binary", Buffer.from([0, 1, 2]));
  git("add", "source.txt", "binary");
  commit();
  const head = git("rev-parse", "HEAD");
  const review = (fileCount, ...flags) => {
    const result = invoke(["kimi-code", "--execute", "--receipt", "--base", "target", ...flags]);
    assert.equal(result.status, 0, result.stdout + result.stderr);
    const { scope, answer } = JSON.parse(result.stdout);
    const data = JSON.parse(answer);
    assert.ok(data.prompt.startsWith(prompt));
    assert.equal(data.history, "1");
    const patch = data.prompt.slice(data.prompt.indexOf("diff --git"));
    assert.match(patch, /-previous text/);
    assert.match(patch, /Binary files .* differ/);
    assert.doesNotMatch(patch, /upstream|ignored|node_modules/);
    assert.deepEqual(scope, {
      mode: "branch-diff", head, base, mergeBase, committedOnly: flags.includes("--committed-only"),
      fileCount, binaryCount: 1, sha256: createHash("sha256").update(patch).digest("hex"),
    });
    return patch;
  };
  const clean = review(3);
  assert.match(clean, /\+branch text/);
  file("staged", "index addition\n");
  git("add", "staged");
  file("source.txt", "working text\n");
  file("-new 文本", "new text\n");
  if (process.platform !== "win32") chmodSync(path.join(dir, "-new 文本"), 0o755);
  file("ignored", "ignored secret");
  const index = readFileSync(path.join(dir, ".git", "index"));
  const patch = review(5);
  assert.match(patch, /\+working text/);
  assert.match(patch, /\+index addition/);
  assert.match(patch, /\+new text/);
  if (process.platform !== "win32") assert.match(patch, /new file mode 100755/);
  assert.doesNotMatch(patch, /branch text/);
  assert.equal(review(3, "--committed-only"), clean);
  assert.deepEqual(readFileSync(path.join(dir, ".git", "index")), index);
  assert.equal(readFileSync(source, "utf8"), "working text\n");
  assert.equal(git("rev-parse", "HEAD"), head);
});

test("--base accepts an empty diff and omits ignored replacements for staged deletions", (t) => {
  const { dir, git, commit, invoke, source } = fixture(t);
  const local = path.join(dir, "private");
  writeFileSync(source, "committed");
  writeFileSync(path.join(dir, ".gitignore"), "/kimi\n/private\n");
  writeFileSync(local, "previously tracked\n");
  git("add", "-f", ".gitignore", "private");
  commit();
  const review = () => {
    const result = invoke(["kimi-code", "--execute", "--receipt", "--base", "HEAD"]);
    assert.equal(result.status, 0, result.stdout);
    return JSON.parse(result.stdout);
  };
  const clean = review();
  assert.equal(clean.scope.fileCount, 0);
  assert.equal(clean.scope.sha256, createHash("sha256").digest("hex"));
  git("rm", "--cached", "private");
  writeFileSync(local, "local secret\n");
  const { answer } = review();
  assert.doesNotMatch(answer, /local secret/);
  assert.match(answer, /deleted file mode/);
  assert.equal(readFileSync(local, "utf8"), "local secret\n");
});

test("source Git settings exclude personal files from both the snapshot and the patch", (t) => {
  const { dir, git, source, invoke, commit } = fixture(t);
  const global = path.join(dir, "node_modules", "global.config");
  const ignore = path.join(dir, "node_modules", "personal.ignore");
  writeFileSync(ignore, "/personal.txt\n/kimi\n");
  git("config", "--file", global, "core.excludesFile", ignore);
  git("config", "--file", global, "core.autocrlf", "true");
  writeFileSync(path.join(dir, "personal.txt"), "private marker\n");
  writeFileSync(path.join(dir, "visible.txt"), "visible marker\n");
  writeFileSync(source, "line one\nline two\n");
  git("add", "source.txt");
  commit();
  writeFileSync(source, "line one\r\nline two\r\n");
  for (const flags of [[], ["--base", "HEAD"]]) {
    const result = invoke(["kimi-code", "--execute", "--receipt", ...flags], prompt, dir, {
      GIT_CONFIG_GLOBAL: global, GIT_CONFIG_NOSYSTEM: "1",
    });
    assert.equal(result.status, 0, result.stdout);
    const { answer, scope } = JSON.parse(result.stdout);
    assert.doesNotMatch(answer, /personal\.txt|private marker/);
    if (flags.length) {
      assert.equal(scope.fileCount, 1);
      assert.match(answer, /visible marker/);
      assert.doesNotMatch(answer, /diff --git a\/source.txt/);
    }
  }
});

test("--base refuses missing revisions and excessive patches before dispatch", (t) => {
  const { invoke, source } = fixture(t);
  writeFileSync(source, "x".repeat(1024 * 1024));
  for (const base of ["missing", "HEAD"]) {
    const result = invoke(["kimi-code", "--execute", "--receipt", "--base", base]);
    assert.equal(result.status, 1);
    const receipt = JSON.parse(result.stdout);
    assert.equal(receipt.code, "SCOPE_ERROR");
    assert.equal(receipt.answer, null);
  }
});

test("--base preserves staged modes, repository line endings and source privacy in a linked worktree", (t) => {
  const { dir, git, commit, invoke, source } = fixture(t);
  git("config", "core.filemode", "false");
  git("config", "core.autocrlf", "false");
  writeFileSync(source, "old\nsecond\nthird\n");
  git("add", "source.txt");
  commit();
  const worktree = path.join(dir, "node_modules", "linked");
  git("worktree", "add", "--detach", worktree, "HEAD");
  git("-C", worktree, "update-index", "--chmod=+x", "source.txt");
  const run = () => {
    const result = invoke(["kimi-code", "--execute", "--base", "HEAD", "--receipt"], prompt, worktree);
    assert.equal(result.status, 0, result.stdout);
    const { answer, scope } = JSON.parse(result.stdout);
    assert.equal(scope.fileCount, 1);
    const data = JSON.parse(answer);
    assert.equal(data.sourceLogs, false);
    assert.match(data.prompt, /old mode 100644\nnew mode 100755/);
    return data.prompt;
  };
  assert.doesNotMatch(run(), /@@/);
  git("config", "core.autocrlf", "true");
  writeFileSync(path.join(worktree, "source.txt"), "old\r\nnew\r\nthird\r\n");
  assert.match(run(), / old\n-second\n\+new\n third\n/);
  assert.match(git("-C", worktree, "ls-files", "--stage"), /^100755 /);
});

test("--base refuses unsupported overlay types but can review committed symlinks", (t) => {
  const { git, invoke, source, commit } = fixture(t);
  git("config", "core.symlinks", "false");
  const blob = git("rev-parse", "HEAD:source.txt");
  git("update-index", "--add", "--cacheinfo", "120000", blob, "source.txt");
  const run = (...flags) => JSON.parse(invoke(["kimi-code", "--execute", "--receipt", ...flags]).stdout);
  assert.equal(run("--base", "HEAD").code, "SCOPE_ERROR");
  commit();
  writeFileSync(source, "regular");
  git("update-index", "--add", "--cacheinfo", "100644", blob, "source.txt");
  assert.equal(run("--base", "HEAD").code, "SCOPE_ERROR");
  const committed = run("--base", "HEAD~1", "--committed-only");
  assert.match(JSON.parse(committed.answer).prompt, /new file mode 120000/);
  assert.equal(readFileSync(source, "utf8"), "regular");
});

test("agy sends one literal message to the selected model without Kimi credentials", (t) => {
  const { dir, source } = fixture(t);
  const fake = path.join(dir, process.platform === "win32" ? "agy.exe" : "agy");
  writeFileSync(fake, "", { mode: 0o755 });
  const mock = path.join(dir, "mock.mjs");
  writeFileSync(
    mock,
    `
    import child from "node:child_process";
    import { syncBuiltinESMExports } from "node:module";
    import assert from "node:assert/strict";
    const spawn=child.spawn;
    child.spawn=(program,args,options)=>{
      assert.equal(program,${JSON.stringify(fake)});
      return spawn(process.execPath,[${JSON.stringify(path.join(dir, "provider.mjs"))},...args], options);
    };
    syncBuiltinESMExports();
  `,
  );
  writeFileSync(
    path.join(dir, "provider.mjs"),
    `
    import {readFileSync} from "node:fs";
    const event=JSON.parse(readFileSync(0,"utf8"));
    const response=JSON.stringify({args:process.argv.slice(2),event,cwd:process.cwd(),snapshot:readFileSync("source.txt","utf8"),
      key:process.env.KIMI_API_KEY,config:process.env.KIMI_CODE_HOME});
    console.log("startup warning");
    console.log(JSON.stringify({event:"message",content:"ignore intermediate response"}));
    const result={status:event.message.content==="fail"?"ERROR":"SUCCESS",response};
    if (event.message.content==="evidence") result.model = "observed-variant";
    if (event.message.content==="exact") result.model = process.argv[3];
    console.log(JSON.stringify({event:"result",result}));
  `,
  );
  const call = (key, input, ...flags) =>
    spawnSync(process.execPath, ["--import", pathToFileURL(mock).href, script, key, "--execute", "--repo", dir, ...flags], {
      input,
      encoding: "utf8",
      timeout: 25000,
      env: {
        ...process.env,
        PATH: dir + path.delimiter + process.env.PATH,
        HOME: dir, USERPROFILE: dir,
        KIMI_API_KEY: "dummy",
        KIMI_CODE_HOME: "dummy",
      },
    });
  for (const [key, model] of [
    ["agy-neon", "gemini-4-neon-high"],
    ["agy-helium", "gemini-helium-medium"],
  ]) {
    const result = call(key, prompt);
    assert.equal(result.status, 0, result.stderr);
    const { cwd, ...data } = JSON.parse(result.stdout);
    assert.deepEqual(data, {
      args: [
        "--model",
        model,
        "--mode",
        "plan",
        "--disable-slash-commands",
        "--input-format",
        "stream-json",
        "--output-format",
        "stream-json",
      ],
      event: { event: "user", message: { content: prompt } },
      snapshot: "unsaved",
    });
    assert.equal(existsSync(cwd), false);
    assert.equal(readFileSync(source, "utf8"), "unsaved");
  }
  const failure = call("agy-neon", "fail");
  assert.equal(failure.status, 1);
  assert.equal(failure.stdout, "");
  const mismatch = call("agy-neon", "evidence", "--receipt");
  assert.equal(mismatch.status, 1);
  const observed = JSON.parse(mismatch.stdout);
  assert.equal(observed.status, "error");
  assert.equal(observed.code, "MODEL_MISMATCH");
  assert.equal(observed.answer, null);
  assert.equal(observed.modelEvidence, "mismatch");
  assert.equal(observed.reportedModel, "observed-variant");
  assert.equal(observed.model, "gemini-4-neon-high");
  assert.equal(observed.effort, "high");
  assert.equal(JSON.parse(call("agy-neon", "exact", "--receipt").stdout).modelEvidence, "exact");
  const unknown = JSON.parse(call("agy-helium", prompt, "--receipt").stdout);
  assert.equal(unknown.reportedModel, null);
  assert.equal(unknown.effort, "medium");
});

test("worktree snapshots skip required Git filters and keep the unfiltered overlay", (t) => {
  const { dir, git, invoke } = fixture(t);
  writeFileSync(path.join(dir, ".gitattributes"), "source.txt filter=Test.Filter\n");
  git("config", "filter.Test.Filter.clean", "echo ran > filter-ran && cat");
  git("config", "filter.Test.Filter.required", "true");
  const result = invoke(["kimi-code", "--execute", "--base", "HEAD"]);
  assert.equal(existsSync(path.join(dir, "filter-ran")), false);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(JSON.parse(result.stdout).content, "unsaved");
});

test("failed provider receipts redact common tokens and colon assignments", (t) => {
  const { invoke } = fixture(t);
  const sample = "SAMPLEVALUE12345";
  const secrets = ["xoxb-", "gho_", "AKIA", "glpat-"].map(prefix => prefix + sample);
  secrets.push(["PRIVATE_TOKEN", sample].join(": "));
  const result = invoke(["kimi-code", "--execute", "--receipt"], "diagnostic " + secrets.join(" "));
  assert.equal(result.status, 1);
  const { diagnostic } = JSON.parse(result.stdout);
  assert.match(diagnostic, /diagnostic/);
  assert.doesNotMatch(diagnostic, /SAMPLEVALUE/);
});

test("a custom CLI without a supported adapter is rejected before dispatch", (t) => {
  const { dir, invoke } = fixture(t);
  mkdirSync(path.join(dir, ".lyrastack"));
  writeFileSync(path.join(dir, ".lyrastack/config.json"), JSON.stringify({
    providers: { custom: { kind: "cli", binary: "other-tool", model: "custom" } },
  }));
  const result = invoke(["custom", "--execute", "--receipt"]);
  assert.equal(result.status, 1);
  assert.equal(JSON.parse(result.stdout).code, "UNSUPPORTED_ADAPTER");
});

test("panel timeout exits promptly when roots are absent or a child never closes stdio", (t) => {
  const dir = mkdtempSync(path.join(tmpdir(), "lyra-timeout-"));
  const pidFile = path.join(dir, "descendant.pid");
  t.after(() => {
    if (existsSync(pidFile)) {
      const pid = Number(readFileSync(pidFile, "utf8").trim());
      if (Number.isSafeInteger(pid) && pid > 1) {
        try {
          process.kill(pid, "SIGKILL");
        } catch {}
      }
    }
    rmSync(dir, { recursive: true, force: true, maxRetries: 3 });
  });
  const bin = path.join(dir, "node_modules", "@moonshot-ai", "kimi-code", "dist");
  mkdirSync(bin, { recursive: true });
  writeFileSync(
    path.join(bin, "main.mjs"),
    `
    import { readFileSync, writeFileSync } from "node:fs";
    import { spawn } from "node:child_process";
    import { tmpdir } from "node:os";
    const target = readFileSync(0, "utf8");
    console.error("descendant-stderr");
    const child = spawn(process.execPath, ["-e", "setTimeout(() => {}, 10000)"], {
      cwd: tmpdir(),
      detached: true,
      windowsHide: true,
      stdio: "inherit",
    });
    writeFileSync(target, String(child.pid));
    setInterval(() => {}, 1000);
    `,
  );
  if (process.platform !== "win32")
    writeFileSync(path.join(dir, "kimi"), "#!/usr/bin/env node\nimport('./node_modules/@moonshot-ai/kimi-code/dist/main.mjs');\n", { mode: 0o755 });
  const env = { ...process.env, PATH: dir + path.delimiter + process.env.PATH, HOME: dir, USERPROFILE: dir };
  for (const key of Object.keys(env)) {
    if (/^(?:systemroot|windir)$/i.test(key)) delete env[key];
  }

  const started = performance.now();
  const result = spawnSync(
    process.execPath,
    [script, "kimi-code", "--execute", "--receipt", "--timeout-ms", "600", "--repo", dir],
    { input: pidFile, encoding: "utf8", env, timeout: 8000 },
  );
  const elapsed = performance.now() - started;
  assert.equal(result.status, 1);
  assert.equal(existsSync(pidFile), true);
  assert.ok(elapsed < 5000, `descendant timeout took ${elapsed.toFixed(0)}ms`);
  const receipt = JSON.parse(result.stdout);
  assert.equal(receipt.code, "TIMEOUT");
  assert.match(receipt.diagnostic ?? "", /descendant-stderr/);

  for (const [label, exitCode, expectedKill] of [
    ["stuck", null, true],
    ["exited", 0, false],
  ]) {
    const stateFile = path.join(dir, `${label}-state.json`);
    const mock = path.join(dir, `${label}-child.mjs`);
    writeFileSync(
      mock,
      `
      import child from "node:child_process";
      import { EventEmitter } from "node:events";
      import { writeFileSync } from "node:fs";
      import { PassThrough } from "node:stream";
      import { syncBuiltinESMExports } from "node:module";
      child.spawn = () => {
        const fake = new EventEmitter();
        const hold = setInterval(() => {}, 10000);
        const destroyed = { stdin: false, stdout: false, stderr: false };
        let killCalled = false;
        fake.pid = 1;
        fake.exitCode = ${JSON.stringify(exitCode)};
        fake.signalCode = null;
        for (const name of ["stdin", "stdout", "stderr"]) {
          const stream = new PassThrough();
          const destroy = stream.destroy.bind(stream);
          stream.destroy = (...args) => {
            destroyed[name] = true;
            return destroy(...args);
          };
          fake[name] = stream;
        }
        fake.kill = () => {
          killCalled = true;
          return false;
        };
        fake.unref = () => {
          clearInterval(hold);
          writeFileSync(
            ${JSON.stringify(stateFile)},
            JSON.stringify({
              unrefCalled: true,
              killCalled,
              stdin: destroyed.stdin && fake.stdin.destroyed,
              stdout: destroyed.stdout && fake.stdout.destroyed,
              stderr: destroyed.stderr && fake.stderr.destroyed,
            }),
          );
          return fake;
        };
        setImmediate(() => fake.stderr.write("stuck-child-stderr"));
        return fake;
      };
      syncBuiltinESMExports();
      `,
    );
    const fallbackStart = performance.now();
    const fallback = spawnSync(
      process.execPath,
      ["--import", pathToFileURL(mock).href, script, "kimi-code", "--execute", "--receipt", "--timeout-ms", "50", "--repo", dir],
      { input: label, encoding: "utf8", env, timeout: 5000 },
    );
    const fallbackElapsed = performance.now() - fallbackStart;
    assert.equal(fallback.status, 1);
    assert.ok(fallbackElapsed < 3000, `${label} fallback timeout took ${fallbackElapsed.toFixed(0)}ms`);
    const fallbackReceipt = JSON.parse(fallback.stdout);
    assert.equal(fallbackReceipt.code, "TIMEOUT");
    assert.match(fallbackReceipt.diagnostic ?? "", /stuck-child-stderr/);
    assert.deepEqual(JSON.parse(readFileSync(stateFile, "utf8")), {
      unrefCalled: true,
      killCalled: expectedKill,
      stdin: true,
      stdout: true,
      stderr: true,
    });
  }
});

test("snapshot cleanup failure is flagged in receipt and plain stderr without masking errors or exposing paths", (t) => {
  const { dir, invoke } = fixture(t);
  const snapshotTmp = mkdtempSync(path.join(tmpdir(), "lyra-snapshot-tmp-"));
  t.after(() => rmSync(snapshotTmp, { recursive: true, force: true, maxRetries: 5 }));
  const mock = path.join(dir, "cleanup-fail.mjs");
  writeFileSync(
    mock,
    `
    import fs from "node:fs";
    import path from "node:path";
    import { syncBuiltinESMExports } from "node:module";
    const originalRmSync = fs.rmSync;
    fs.rmSync = (target, options) => {
      if (typeof target === "string" && path.basename(target).startsWith("lyrastack-kimi-")) {
        throw Object.assign(new Error("EBUSY: resource busy, unlink " + target), { code: "EBUSY" });
      }
      return originalRmSync(target, options);
    };
    syncBuiltinESMExports();
    `,
  );
  const runWithCleanupFailure = (input, extraArgs = ["--receipt"]) =>
    spawnSync(
      process.execPath,
      ["--import", pathToFileURL(mock).href, script, "kimi-code", "--execute", ...extraArgs, "--repo", dir],
      {
        input,
        encoding: "utf8",
        timeout: 25000,
        env: {
          ...process.env,
          PATH: dir + path.delimiter + process.env.PATH,
          HOME: dir,
          USERPROFILE: dir,
          TMPDIR: snapshotTmp,
          TEMP: snapshotTmp,
          TMP: snapshotTmp,
        },
      },
    );

  const ok = runWithCleanupFailure(prompt);
  assert.equal(ok.status, 0, ok.stderr);
  assert.equal(ok.stderr, "");
  const okReceipt = JSON.parse(ok.stdout);
  const { answer, ...okMeta } = okReceipt;
  assert.doesNotMatch(JSON.stringify(okMeta), /lyrastack-kimi-|EBUSY/);
  assert.equal(okReceipt.status, "ok");
  assert.equal(okReceipt.cleanupFailed, true);
  assert.equal(JSON.parse(answer).prompt, prompt);

  const plain = runWithCleanupFailure(prompt, []);
  assert.equal(plain.status, 0);
  assert.equal(plain.stderr, "warning: failed to remove temporary snapshot\n");
  assert.doesNotMatch(plain.stderr, /lyrastack-kimi-|EBUSY/);
  assert.equal(JSON.parse(plain.stdout).prompt, prompt);

  const failed = runWithCleanupFailure("fail");
  assert.equal(failed.status, 1);
  assert.equal(failed.stderr, "");
  assert.doesNotMatch(failed.stdout, /lyrastack-kimi-|EBUSY/);
  const failReceipt = JSON.parse(failed.stdout);
  assert.equal(failReceipt.status, "error");
  assert.equal(failReceipt.code, "PROVIDER_ERROR");
  assert.equal(failReceipt.cleanupFailed, true);

  const plainFailed = runWithCleanupFailure("fail", []);
  assert.equal(plainFailed.status, 1);
  assert.equal(plainFailed.stdout, "");
  assert.match(plainFailed.stderr, /kimi returned no valid response/);
  assert.match(plainFailed.stderr, /access denied/);
  assert.match(plainFailed.stderr, /warning: failed to remove temporary snapshot\n$/);
  assert.doesNotMatch(plainFailed.stderr, /lyrastack-kimi-|EBUSY|sensitive-error/);

  assert.equal(readdirSync(snapshotTmp).filter((name) => name.startsWith("lyrastack-kimi-")).length, 4);

  const clean = invoke(["kimi-code", "--execute", "--receipt"]);
  assert.equal(clean.status, 0, clean.stderr);
  assert.equal(Object.hasOwn(JSON.parse(clean.stdout), "cleanupFailed"), false);
});

test("POSIX timeout terminates a surviving non-detached descendant after wrapper exit", {
  skip: process.platform === "win32",
}, async (t) => {
  const dir = mkdtempSync(path.join(tmpdir(), "lyra-posix-pgid-"));
  const pidFile = path.join(dir, "descendant.pid");
  t.after(() => {
    if (existsSync(pidFile)) {
      const pid = Number(readFileSync(pidFile, "utf8").trim());
      if (Number.isSafeInteger(pid) && pid > 1) {
        try {
          process.kill(pid, "SIGKILL");
        } catch {}
      }
    }
    rmSync(dir, { recursive: true, force: true, maxRetries: 3 });
  });
  const bin = path.join(dir, "node_modules", "@moonshot-ai", "kimi-code", "dist");
  mkdirSync(bin, { recursive: true });
  writeFileSync(
    path.join(bin, "main.mjs"),
    `
    import { readFileSync, writeFileSync } from "node:fs";
    import { spawn } from "node:child_process";
    import { tmpdir } from "node:os";
    const target = readFileSync(0, "utf8");
    const descendant = spawn(process.execPath, ["-e", "setTimeout(() => {}, 15000)"], {
      cwd: tmpdir(),
      detached: false,
      stdio: "inherit",
    });
    writeFileSync(target, String(descendant.pid));
    process.exit(0);
    `,
  );
  writeFileSync(
    path.join(dir, "kimi"),
    "#!/usr/bin/env node\nimport('./node_modules/@moonshot-ai/kimi-code/dist/main.mjs');\n",
    { mode: 0o755 },
  );
  const env = { ...process.env, PATH: dir + path.delimiter + process.env.PATH, HOME: dir, USERPROFILE: dir };
  const started = performance.now();
  const result = spawnSync(
    process.execPath,
    [script, "kimi-code", "--execute", "--receipt", "--timeout-ms", "600", "--repo", dir],
    { input: pidFile, encoding: "utf8", env, timeout: 8000 },
  );
  const elapsed = performance.now() - started;
  assert.equal(result.status, 1);
  assert.equal(existsSync(pidFile), true);
  assert.ok(elapsed < 5000, `POSIX group timeout took ${elapsed.toFixed(0)}ms`);
  const receipt = JSON.parse(result.stdout);
  assert.equal(receipt.code, "TIMEOUT");

  const descendantPid = Number(readFileSync(pidFile, "utf8").trim());
  assert.ok(Number.isSafeInteger(descendantPid) && descendantPid > 1);
  const deadline = performance.now() + 1000;
  let alive = true;
  while (performance.now() < deadline) {
    try {
      process.kill(descendantPid, 0);
    } catch (error) {
      if (error.code === "ESRCH") {
        alive = false;
        break;
      }
      throw error;
    }
    if (process.platform === "linux") {
      try {
        const stat = readFileSync(`/proc/${descendantPid}/stat`, "utf8");
        const closeParen = stat.lastIndexOf(")");
        const state = closeParen === -1 ? "" : stat.slice(closeParen + 1).trimStart()[0];
        if (state === "Z" || state === "X") {
          alive = false;
          break;
        }
      } catch (error) {
        if (error?.code === "ENOENT" || error?.code === "ESRCH") {
          alive = false;
          break;
        }
      }
    }
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  assert.equal(alive, false);
});
