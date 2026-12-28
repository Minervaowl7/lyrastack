import { execFileSync, spawn, spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { parseArgs } from "node:util";

const models = new Map([
  ["kimi-code", { cli: "kimi", model: "kimi-code/k3.1-pro" }],
  ["kimi-code-k3.2-flash-max", { cli: "kimi", model: "kimi-code/k3.2-flash", effort: "max" }],
  ["agy-neon", { cli: "agy", model: "gemini-4-neon-high", effort: "high" }],
  ["agy-helium", { cli: "agy", model: "gemini-helium-medium", effort: "medium" }],
]);
const windows = process.platform === "win32";

class PanelError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

function executable(name) {
  for (const dir of process.env.PATH.split(path.delimiter).filter(path.isAbsolute)) {
    if (name === "kimi") {
      const entry = path.join(dir, "node_modules/@moonshot-ai/kimi-code/dist/main.mjs");
      if (existsSync(entry)) return [process.execPath, entry];
    }
    const binary = path.join(dir, windows ? name + ".exe" : name);
    if (existsSync(binary)) return [binary];
  }
  throw new PanelError("CLI_UNAVAILABLE", name + " executable unavailable");
}

async function readPrompt() {
  if (process.stdin.isTTY) throw new Error("pipe a prompt on stdin");
  const chunks = [];
  let size = 0;
  for await (const chunk of process.stdin) {
    if ((size += chunk.length) > 1024 * 1024) throw new Error("prompt exceeds 1 MiB");
    chunks.push(chunk);
  }
  const prompt = new TextDecoder("utf-8", { fatal: true }).decode(Buffer.concat(chunks));
  if (!prompt.trim() || prompt.includes("\0")) throw new Error("invalid prompt");
  return prompt;
}

function agyAnswer(output) {
  const turns = output
    .split(/\r?\n/)
    .filter((line) => line.trim())
    .map((line) => JSON.parse(line))
    .filter((item) => item.event === "result");
  const result = turns[0]?.result;
  if (turns.length === 1 && result?.status === "SUCCESS" && typeof result.response === "string") {
    const reportedModel = typeof result.model === "string" && /^[\w./:+-]{1,128}$/.test(result.model)
      ? result.model : null;
    return { answer: result.response, reportedModel };
  }
  return null;
}

function ask(cwd, env, { cli, model, effort }, prompt, timeout) {
  const [program, ...args] = executable(cli);
  if (cli === "agy") {
    args.push(
      "--model",
      model,
      "--mode",
      "plan",
      "--disable-slash-commands",
      "--input-format",
      "stream-json",
      "--output-format",
      "stream-json",
    );
    prompt = JSON.stringify({ event: "user", message: { content: prompt } }) + "\n";
  } else {
    args.push("-m", model, "-p", "--stdin", "--output-format", "text");
    for (const key of ["KIMI_CODE_HOME", "KIMI_API_KEY"]) {
      if (process.env[key]) env[key] = process.env[key];
    }
    if (effort) env.KIMI_MODEL_THINKING_EFFORT = effort;
  }
  return new Promise((resolve, reject) => {
    const child = spawn(program, args, {
      cwd,
      env,
      detached: !windows,
      windowsHide: true,
      stdio: ["pipe", "pipe", "ignore"],
    });
    let failure;
    const chunks = [];
    let size = 0;
    function stop(reason) {
      if (failure || !child.pid) return;
      failure = reason;
      if (windows) {
        spawnSync(
          path.join(process.env.SystemRoot, "System32", "taskkill.exe"),
          ["/pid", String(child.pid), "/t", "/f"],
          { windowsHide: true, timeout: 5000, stdio: "ignore" },
        );
        child.kill();
      } else {
        try {
          process.kill(-child.pid, "SIGKILL");
        } catch {
          child.kill("SIGKILL");
        }
      }
    }
    const timer = setTimeout(() => stop(new PanelError("TIMEOUT", cli + " timed out")), timeout);
    child.on("error", () => {
      failure = new PanelError("CLI_UNAVAILABLE", cli + " failed to start");
    });
    child.stdin.on("error", () => stop(new PanelError("STDIN_ERROR", cli + " rejected stdin")));
    child.stdin.end(prompt);
    child.stdout.on("data", (chunk) => {
      if ((size += chunk.length) > 4 * 1024 * 1024)
        stop(new PanelError("OUTPUT_LIMIT", cli + " response exceeds 4 MiB"));
      else chunks.push(chunk);
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      if (failure) return reject(failure);
      if (code !== 0) return reject(new PanelError("PROVIDER_ERROR", cli + " returned no valid response"));
      const output = Buffer.concat(chunks).toString("utf8");
      try {
        const result = cli === "agy" ? agyAnswer(output) : { answer: output, reportedModel: null };
        if (!result?.answer.trim()) return reject(new PanelError("INVALID_RESPONSE", cli + " returned no valid response"));
        resolve(result);
      } catch {
        reject(new PanelError("INVALID_RESPONSE", "agy returned malformed events"));
      }
    });
  });
}

async function run(receipt) {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      execute: { type: "boolean" },
      receipt: { type: "boolean" },
      repo: { type: "string" },
      "timeout-ms": { type: "string", default: "300000" },
    },
  });
  const route = models.get(positionals[0]);
  if (route) {
    receipt.provider = positionals[0];
    receipt.model = route.model;
    receipt.effort = route.effort ?? null;
  }
  const timeout = Number(values["timeout-ms"]);
  if (
    !route ||
    positionals.length !== 1 ||
    !values.execute ||
    !values.repo ||
    !Number.isSafeInteger(timeout) ||
    timeout < 1 ||
    timeout > 1800000
  ) {
    throw new PanelError(
      "INVALID_ARGUMENTS",
      "expected a panel route, --execute --repo <local path> and optional --timeout-ms (1..1800000)",
    );
  }
  const prompt = await readPrompt();
  const [git] = executable("git");
  const repo = realpathSync(values.repo);
  const env = {};
  for (const key of [
    "PATH",
    "HOME",
    "USERPROFILE",
    "SystemRoot",
    "LOCALAPPDATA",
    "APPDATA",
    "TMP",
    "TEMP",
    "TMPDIR",
    "LANG",
    "HTTPS_PROXY",
    "HTTP_PROXY",
    "NO_PROXY",
  ]) {
    if (process.env[key]) env[key] = process.env[key];
  }
  const dir = mkdtempSync(path.join(tmpdir(), "lyrastack-" + route.cli + "-"));
  try {
    const snapshot = path.join(dir, "snapshot");
    const options = {
      cwd: dir,
      windowsHide: true,
      timeout: 60000,
      stdio: "ignore",
      env: {
        ...env,
        GIT_CONFIG_GLOBAL: path.join(dir, "no-config"),
        GIT_CONFIG_NOSYSTEM: "1",
        GIT_ALLOW_PROTOCOL: "file",
      },
    };
    try {
      execFileSync(
        git,
        ["clone", "--no-local", "--no-checkout", "--depth", "1", "--no-tags", "--", repo, snapshot],
        options,
      );
      execFileSync(git, ["-C", snapshot, "remote", "remove", "origin"], options);
      execFileSync(git, ["-C", snapshot, "-c", "core.symlinks=false", "checkout", "--detach", "HEAD"], options);
    } catch {
      throw new PanelError("SNAPSHOT_ERROR", "unable to prepare detached Git snapshot");
    }
    return await ask(snapshot, env, route, prompt, timeout);
  } finally {
    rmSync(dir, { recursive: true, force: true, maxRetries: 5 });
  }
}

const started = performance.now();
const structured = process.argv.slice(2).includes("--receipt");
const receipt = { provider: null, model: null, effort: null, answer: null, reportedModel: null };
try {
  Object.assign(receipt, await run(receipt), { status: "ok" });
  if (!structured) process.stdout.write(receipt.answer);
} catch (error) {
  receipt.status = "error";
  receipt.code = error instanceof PanelError ? error.code : "PANEL_ERROR";
  if (!structured) console.error(error.message);
  process.exitCode = 1;
}
if (structured) {
  receipt.durationMs = Math.round(performance.now() - started);
  console.log(JSON.stringify(receipt));
}
