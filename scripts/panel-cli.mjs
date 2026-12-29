import { execFileSync, spawn, spawnSync } from "node:child_process";
import { copyFileSync, existsSync, lstatSync, mkdirSync, mkdtempSync, opendirSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { parseArgs } from "node:util";
import { getProviders, invocation, resolveBinary } from "./provider-registry.mjs";

const windows = process.platform === "win32";

class PanelError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

function executable(name) {
  const binary = resolveBinary(name);
  if (!binary) throw new PanelError("CLI_UNAVAILABLE", name + " executable unavailable");
  return binary;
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
  const turns = [];
  for (const line of output.split(/\r?\n/)) {
    if (!line.trimStart().startsWith("{")) continue;
    try {
      const item = JSON.parse(line);
      if (item.event === "result") turns.push(item);
    } catch {
      continue;
    }
  }
  const result = turns[0]?.result;
  if (turns.length === 1 && result?.status === "SUCCESS" && typeof result.response === "string") {
    const reportedModel = typeof result.model === "string" && /^[\w./:+-]{1,128}$/.test(result.model)
      ? result.model : null;
    return { answer: result.response, reportedModel };
  }
  return null;
}

function diagnostic(bytes, truncated) {
  let safe = bytes.toString("utf8")
    .replace(/\x1b\[[0-?]*[ -/]*[@-~]/g, "")
    .replace(/\bauthorization\s*:[^\r\n]*/gi, "[redacted]")
    .replace(/[^\P{Cc}\r\n]|\p{Cf}/gu, " ")
    .replace(/\b(?:bearer|basic)\s+\S+|\b(?:\w+_)?(?:API_KEY|SECRET|TOKEN|PASSWORD)\s*=\s*(?:"[^"]*"|'[^']*'|\S+)/gi, "[redacted]")
    .replace(/(?:sk-|AIza|ghp_|github_pat_)[\w-]{8,}/gi, "[redacted]")
    .trim();
  if (truncated) safe = safe.replace(/^\S*(?:[ \t]+\S+)?/, "[truncated]");
  return Buffer.from(safe.replace(/[\r\n]+/g, " ")).subarray(-2048).toString("utf8").replace(/^\uFFFD/, "") || null;
}

function ask(cwd, env, { binary: cli, model, effort }, prompt, timeout) {
  const program = executable(cli);
  const args = [];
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
    if (cli === "kimi") {
      for (const key of ["KIMI_CODE_HOME", "KIMI_API_KEY"]) {
        if (process.env[key]) env[key] = process.env[key];
      }
      if (effort) env.KIMI_MODEL_THINKING_EFFORT = effort;
    }
  }
  return new Promise((resolve, reject) => {
    const child = spawn(...invocation(program, args, {
      cwd,
      env,
      detached: !windows,
      windowsHide: true,
      stdio: ["pipe", "pipe", "pipe"],
    }));
    let failure;
    let stderr = Buffer.alloc(0);
    let truncated = false;
    child.stderr.on("data", (chunk) => {
      truncated ||= stderr.length + chunk.length > 2048;
      stderr = Buffer.concat([stderr, chunk]).subarray(-2048);
    });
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
      if (!failure && code !== 0) failure = new PanelError("PROVIDER_ERROR", cli + " returned no valid response");
      if (!failure) {
        const output = Buffer.concat(chunks).toString("utf8");
        const result = cli === "agy" ? agyAnswer(output) : { answer: output, reportedModel: null };
        if (result?.answer.trim()) return resolve(result);
        failure = new PanelError("INVALID_RESPONSE", cli + " returned no valid response");
      }
      failure.diagnostic = diagnostic(stderr, truncated);
      reject(failure);
    });
  });
}

function prepareSnapshot(repo, snapshot, env, committedOnly) {
  const dir = path.dirname(snapshot);
  const relative = path.relative(repo, dir);
  if (!relative || (!relative.startsWith(".." + path.sep) && !path.isAbsolute(relative)))
    throw Error("snapshot directory inside source");
  let files = 0;
  let bytes = 0;
  const excluded = (name) => /^(?:\.git|node_modules)$/i.test(name);
  function included(name) {
    const parts = name.split("/");
    if (parts.some(excluded)) return false;
    if (parts.some((part) => !part || part === ".." || part === "." || (windows && /[\\:]/.test(part))))
      throw Error("invalid snapshot path");
    return true;
  }

  function copy(name) {
    if (++files > 10000) throw Error("snapshot file limit");
    const parts = name.split("/");
    let source = repo;
    let info;
    for (const part of parts) {
      if (info && !info.isDirectory()) return;
      source = path.join(source, part);
      info = lstatSync(source, { throwIfNoEntry: false });
      if (!info || info.isSymbolicLink()) return;
    }
    if (!info.isFile()) return;
    if ((bytes += info.size) > 64 * 1024 * 1024) throw Error("snapshot size limit");
    const target = path.join(snapshot, name);
    if (lstatSync(target, { throwIfNoEntry: false })?.isDirectory()) rmSync(target, { recursive: true });
    mkdirSync(path.dirname(target), { recursive: true });
    copyFileSync(source, target);
  }

  function walk(prefix) {
    const entries = opendirSync(path.join(repo, prefix));
    try {
      for (let entry; (entry = entries.readSync()); ) {
        if (excluded(entry.name) || entry.isSymbolicLink()) continue;
        const name = prefix + entry.name;
        if (entry.isDirectory()) walk(name + "/");
        else if (entry.isFile()) copy(name);
      }
    } finally {
      entries.closeSync();
    }
  }

  if (!existsSync(path.join(repo, ".git"))) {
    if (committedOnly) throw Error("not a Git repository");
    mkdirSync(snapshot);
    return walk("");
  }
  const binary = executable("git");
  const git = (...args) => execFileSync(...invocation(binary, args, {
    cwd: dir, windowsHide: true, timeout: 60000, maxBuffer: 4 * 1024 * 1024,
    encoding: "utf8", stdio: ["ignore", "pipe", "ignore"],
    env: {
      ...env, GIT_CONFIG_GLOBAL: path.join(dir, "no-config"), GIT_CONFIG_NOSYSTEM: "1",
      GIT_ALLOW_PROTOCOL: "file", GIT_OPTIONAL_LOCKS: "0",
    },
  }));
  const source = (...args) => git("-C", repo, "-c", "core.fsmonitor=false", ...args);
  let head;
  try {
    head = source("rev-parse", "--verify", "--quiet", "HEAD").trim();
  } catch (error) {
    if (committedOnly || error.status !== 1) throw error;
  }
  if (head) {
    git("clone", "--no-local", "--no-checkout", "--depth", "1", "--no-tags", "--", repo, snapshot);
    git("-C", snapshot, "remote", "remove", "origin");
    git("-C", snapshot, "-c", "core.symlinks=false", "checkout", "--detach", head);
    if (committedOnly) return;
  } else {
    mkdirSync(snapshot);
  }
  const changed = head
    ? source("diff", "--no-ext-diff", "--no-renames", "--name-only", "-z", head, "--")
    : source("ls-files", "--cached", "-z");
  const untracked = source("ls-files", "--others", "--exclude-standard", "-z");
  const names = new Set((changed + untracked).split("\0").filter((name) => name && included(name)));
  if (names.size > 10000) throw Error("snapshot file limit");
  for (const name of names) {
    const target = path.join(snapshot, name);
    if (lstatSync(target, { throwIfNoEntry: false })?.isFile()) rmSync(target);
  }
  for (const name of names) copy(name);
}

function argumentsForPanel() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      execute: { type: "boolean" },
      "committed-only": { type: "boolean" },
      receipt: { type: "boolean" },
      repo: { type: "string" },
      "timeout-ms": { type: "string", default: "300000" },
    },
  });
  const route = getProviders()[positionals[0]];
  const timeout = Number(values["timeout-ms"]);
  if (
    route?.kind !== "cli" ||
    positionals.length !== 1 ||
    !values.execute ||
    !values.repo || values.repo.startsWith("-") ||
    !Number.isSafeInteger(timeout) ||
    timeout < 1 ||
    timeout > 1800000
  ) {
    throw new PanelError(
      "INVALID_ARGUMENTS",
      "expected a panel route, --execute --repo <local path> and optional --timeout-ms (1..1800000)",
    );
  }
  return { route, timeout, values };
}

async function run(receipt) {
  let request;
  try {
    request = argumentsForPanel();
  } catch (error) {
    if (error instanceof PanelError) throw error;
    throw new PanelError("INVALID_ARGUMENTS", "invalid panel arguments or provider settings");
  }
  const { route, timeout, values } = request;
  Object.assign(receipt, { provider: route.id, model: route.model, effort: route.effort });
  const prompt = await readPrompt();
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
    "http_proxy", "https_proxy", "no_proxy", "NODE_EXTRA_CA_CERTS", "SSL_CERT_FILE",
    "COMSPEC", "ComSpec", "PATHEXT", "XDG_CONFIG_HOME", "XDG_CACHE_HOME",
  ]) {
    if (process.env[key]) env[key] = process.env[key];
  }
  const dir = mkdtempSync(path.join(tmpdir(), "lyrastack-" + route.binary + "-"));
  try {
    const snapshot = path.join(dir, "snapshot");
    try {
      prepareSnapshot(realpathSync(values.repo), snapshot, env, values["committed-only"]);
    } catch {
      throw new PanelError("SNAPSHOT_ERROR", values["committed-only"]
        ? "unable to prepare committed snapshot; --committed-only requires a Git HEAD"
        : "unable to prepare snapshot (limit 64 MiB and 10000 changed files)");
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
  receipt.diagnostic = error.diagnostic ?? null;
  if (!structured) console.error([error.message, receipt.diagnostic].filter(Boolean).join("\n"));
  process.exitCode = 1;
}
if (structured) {
  receipt.durationMs = Math.round(performance.now() - started);
  console.log(JSON.stringify(receipt));
}
