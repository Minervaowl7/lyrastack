import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";

const script = fileURLToPath(new URL("../scripts/kimi.mjs", import.meta.url));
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
    if (prompt === "fail") { console.error("sensitive error"); process.exit(7); }
    if (prompt === "hang") setInterval(()=>{}, 1000);
    console.log(JSON.stringify(snapshot));
  `,
  );
  const invoke = (args, input = prompt) =>
    spawnSync(process.execPath, [script, ...args, "--repo", dir], {
      input,
      encoding: "utf8",
      timeout: 25000,
      env: {
        ...process.env,
        PATH: dir + path.delimiter + process.env.PATH,
        TEST_API_SECRET: "dummy",
        KIMI_MODEL_THINKING_EFFORT: "low",
      },
    });
  return { invoke, source };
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
      content: "committed",
      ref: "HEAD",
      remotes: "",
      ...(effort ? { effort } : {}),
    });
    assert.equal(existsSync(cwd), false);
    assert.equal(readFileSync(source, "utf8"), "unsaved");
  }
});

test("invalid requests never dispatch, timeout and provider failure never yield an answer", (t) => {
  const { invoke, source } = fixture(t);
  for (const [args, input, error] of [
    [["kimi-code"], prompt, /expected a Kimi route/],
    [["other", "--execute"], prompt, /expected a Kimi route/],
    [["kimi-code", "--execute"], "  ", /invalid prompt/],
    [["kimi-code", "--execute"], "fail", /no valid response/],
    [["kimi-code", "--execute", "--timeout-ms", "200"], "hang", /timed out/],
  ]) {
    const result = invoke(args, input);
    assert.equal(result.status, 1);
    assert.equal(result.stdout, "");
    assert.match(result.stderr, error);
    assert.doesNotMatch(result.stderr, /sensitive error/);
    assert.equal(readFileSync(source, "utf8"), "unsaved");
  }
});
