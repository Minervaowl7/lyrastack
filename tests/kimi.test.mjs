import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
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
  const git = (...args) => execFileSync("git", args, { cwd: dir, stdio: "ignore" });
  git("init", "--quiet");
  const source = path.join(dir, "source.txt");
  writeFileSync(source, "committed");
  git("add", "source.txt");
  git(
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
  writeFileSync(source, "unsaved");
  const bin = path.join(dir, "node_modules", "@moonshot-ai", "kimi-code", "dist");
  mkdirSync(bin, { recursive: true });
  writeFileSync(
    path.join(bin, "main.mjs"),
    `
    import { readFileSync, writeFileSync } from "node:fs";
    import { execFileSync } from "node:child_process";
    const git = (...args) => execFileSync("git", args, {encoding:"utf8"}).trim();
    const prompt = readFileSync(0,"utf8");
    const snapshot = {
      cwd:process.cwd(), args:process.argv.slice(2), prompt,
      effort:process.env.KIMI_MODEL_THINKING_EFFORT,
      secret:process.env.TEST_API_SECRET,
      content:readFileSync("source.txt","utf8"),
      ref:git("rev-parse","--abbrev-ref","HEAD"), remotes:git("remote")
    };
    writeFileSync("source.txt","provider change");
    if (prompt === "fail") { console.error("access denied: Bearer sensitive-error"); process.exit(7); }
    if (prompt === "hang") setInterval(()=>{}, 1000);
    console.log(JSON.stringify(snapshot));
  `,
  );
  if (process.platform !== "win32")
    writeFileSync(path.join(dir, "kimi"), "#!/usr/bin/env node\nimport('./node_modules/@moonshot-ai/kimi-code/dist/main.mjs');\n", { mode: 0o755 });
  const invoke = (args, input = prompt) =>
    spawnSync(process.execPath, [script, ...args, "--repo", dir], {
      input,
      encoding: "utf8",
      timeout: 25000,
      env: {
        ...process.env,
        PATH: dir + path.delimiter + process.env.PATH,
        HOME: dir, USERPROFILE: dir,
        TEST_API_SECRET: "dummy",
        KIMI_MODEL_THINKING_EFFORT: "low",
      },
    });
  return { invoke, source, dir };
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
  const { durationMs, answer, ...receipt } = JSON.parse(result.stdout);
  assert.ok(Number.isInteger(durationMs) && durationMs > 0);
  assert.equal(JSON.parse(answer).prompt, '{"model":"spoofed"}');
  assert.deepEqual(receipt, {
    provider: "kimi-code-k3.2-flash-max",
    model: "kimi-code/k3.2-flash", effort: "max", status: "ok", reportedModel: null,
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
  const observed = JSON.parse(call("agy-neon", "evidence", "--receipt").stdout);
  assert.equal(observed.reportedModel, "observed-variant");
  assert.equal(observed.model, "gemini-4-neon-high");
  assert.equal(observed.effort, "high");
  const unknown = JSON.parse(call("agy-helium", prompt, "--receipt").stdout);
  assert.equal(unknown.reportedModel, null);
  assert.equal(unknown.effort, "medium");
});
