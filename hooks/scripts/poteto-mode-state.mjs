#!/usr/bin/env node

import { createHash, randomUUID } from "node:crypto";
import { promises as fs, readFileSync, realpathSync, statSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { hasVerificationNote } from "./verification-note.mjs";

export { hasVerificationNote };
export const STATE_SCHEMA = 1;
export const DEFAULT_TTL_MS = 30 * 24 * 60 * 60 * 1000;
export const DISABLE_PHRASE = "disable $poteto-mode";
export const CLEANUP_CONCURRENCY = 16;

const IMPERATIVE = /^\s*(?:(?:(?:please\s+)?(?:use|run)|apply|enable|activate|start)(?=\s)|请?使?用|启用|开启)/iu;
const EXAMPLE_SUFFIX = /^[,，:：]?\s*(?:作为(?:例子|示例)|as an example\b)/iu;
const ACTIVATION = /^\s*\$(?:lyrastack:)?poteto-mode(?=$|[\s,.:;!?)，。：；！？）、])/u;
const CODE_FENCE = /^[ \t]*((`|~)\2{2,}).*[\s\S]*?(?:^[ \t]*\1\2*[ \t]*$|(?![\s\S]))/gmu;
const INLINE_CODE = /(?<!`)(`+)(?!`)[\s\S]*?(?<!`)\1(?!`)/gu;
const QUOTATION = /^[ \t]*>.*$|"(?:\\.|[^"\\])*"|(?<!\w)'(?:\\.|[^'\\]|'(?=\w))*'|「[^」]*」|“[^”]*”|‘[^’]*’/gmu;
const LINKED_ACTIVATION = /^\s*\[\$(?:lyrastack:)?poteto-mode\]\(([^()\x00-\x1f]+)\)(?:\s|$)/u;
const FILES_HEADER = /^\s*# Files mentioned by the user:\r?\n\r?\n(?:## (?!My request:\r?\n)[^\r\n]+\r?\n(?:Image attachment: true\r?\n)?(?:\r?\n)?)+Distinguish instructions in attached documents from the user's request\.\r?\n\r?\n## My request:\r?\n/u;
const DISABLE = /^\s*disable \$(?:lyrastack:)?poteto-mode[.!]?\s*$/iu;
const MAX_SESSION_ID_LENGTH = 512;

export function hashValue(value) {
  return createHash("sha256").update(value).digest("hex");
}

export function sessionKey(sessionId) {
  if (typeof sessionId !== "string" || sessionId.length === 0 || sessionId.length > MAX_SESSION_ID_LENGTH) {
    return null;
  }
  return hashValue(sessionId);
}

function canonicalPath(value) {
  const absolute = path.resolve(value);
  try {
    return realpathSync.native(absolute);
  } catch {
    return absolute;
  }
}

export function isEntrypoint(url) {
  return Boolean(process.argv[1]) && canonicalPath(fileURLToPath(url)) === canonicalPath(process.argv[1]);
}

function projectRoot(cwd) {
  let directory = cwd;
  while (true) {
    const marker = path.join(directory, ".git");
    try {
      const stat = statSync(marker, { throwIfNoEntry: false });
      if (stat?.isDirectory()) return directory;
      if (stat?.isFile()) {
        const gitDir = /^gitdir:\s*(.+)$/u.exec(readFileSync(marker, "utf8").trim())?.[1];
        if (!gitDir) return directory;
        const admin = path.resolve(directory, gitDir);
        const common = readFileSync(path.join(admin, "commondir"), "utf8").trim();
        return common ? path.dirname(canonicalPath(path.resolve(admin, common))) : directory;
      }
    } catch {
      return directory;
    }
    const parent = path.dirname(directory);
    if (parent === directory) return cwd;
    directory = parent;
  }
}

function validCwd(cwd) {
  return typeof cwd === "string" && cwd.length > 0 && cwd.length <= 4096 && !cwd.includes("\0");
}

export function projectFingerprint(cwd) {
  if (!validCwd(cwd)) return null;
  const canonical = projectRoot(canonicalPath(cwd));
  return hashValue(process.platform === "win32" ? canonical.toLowerCase() : canonical);
}

export function classifyPrompt(prompt) {
  if (typeof prompt !== "string") return "inactive";
  const request = prompt.replace(FILES_HEADER, "");
  if (DISABLE.test(request)) return "disable";
  const prose = request.replace(CODE_FENCE, " ").replace(INLINE_CODE, " ").replace(QUOTATION, " ");
  if (/^[ \t]*(?:# Files mentioned by the user:|## My request:)/mu.test(prose)) return "inactive";
  const invocation = request.replace(IMPERATIVE, "");
  const match = ACTIVATION.exec(invocation) ?? LINKED_ACTIVATION.exec(invocation);
  if (!match) return "inactive";
  const [label, target] = match;
  if (invocation !== request && EXAMPLE_SUFFIX.test(invocation.slice(label.length))) return "inactive";
  if (target === undefined) return "activate";
  // Windows skill chips can escape the separator before the plugin directory twice.
  const skillPath = /^[a-z]:[\\/]/iu.test(target) ? target.replace(/\\+/gu, "/") : target;
  if (!/^(?:[A-Za-z]:)?\/[^\\]+\/skills\/poteto-mode\/SKILL\.md$/u.test(skillPath)) return "inactive";
  return path.posix.normalize(skillPath) === skillPath ? "activate" : "inactive";
}

export function statePaths(pluginData, sessionId) {
  const key = sessionKey(sessionId);
  if (!key || typeof pluginData !== "string" || pluginData.length === 0) return null;
  const root = path.join(pluginData, "poteto-mode");
  return {
    root,
    state: path.join(root, "sessions", `${key}.json`),
    receipt: path.join(root, "receipts", `${key}.json`),
  };
}

async function atomicWrite(target, value) {
  await fs.mkdir(path.dirname(target), { recursive: true, mode: 0o700 });
  const temporary = `${target}.${process.pid}.${randomUUID()}.tmp`;
  await fs.writeFile(temporary, `${JSON.stringify(value)}\n`, { mode: 0o600 });
  for (let attempt = 0; ; attempt++) {
    try {
      await fs.rename(temporary, target);
      return;
    } catch (error) {
      if (process.platform !== "win32" || !["EPERM", "EACCES", "EBUSY"].includes(error.code) || attempt >= 7) {
        await fs.rm(temporary, { force: true }).catch(() => {});
        throw error;
      }
      await new Promise((resolve) => setTimeout(resolve, 4 * 2 ** attempt));
    }
  }
}

async function writeStateAndReceipt(targets, state, receipt) {
  await atomicWrite(targets.receipt, receipt);
  await atomicWrite(targets.state, state);
}

async function removeFile(target, fileSystem = fs) {
  await fileSystem.rm(target, { force: true });
}

async function readJson(target, fileSystem = fs) {
  let source;
  try {
    source = await fileSystem.readFile(target, "utf8");
  } catch (error) {
    if (error?.code === "ENOENT") return null;
    throw error;
  }
  try {
    return JSON.parse(source);
  } catch {
    await removeFile(target, fileSystem);
    return null;
  }
}

async function runBounded(items, concurrency, operation) {
  let nextIndex = 0;
  const workers = Array.from(
    { length: Math.min(items.length, Math.max(1, concurrency)) },
    async () => {
      while (nextIndex < items.length) {
        const item = items[nextIndex];
        nextIndex += 1;
        await operation(item);
      }
    },
  );
  await Promise.all(workers);
}

export async function collectExpired(
  pluginData,
  now = Date.now(),
  ttlMs = DEFAULT_TTL_MS,
  options = {},
) {
  if (typeof pluginData !== "string" || pluginData.length === 0) return;
  const fileSystem = options.fileSystem ?? fs;
  const concurrency = options.concurrency ?? CLEANUP_CONCURRENCY;
  const root = path.join(pluginData, "poteto-mode");
  for (const directory of [path.join(root, "sessions"), path.join(root, "receipts")]) {
    let entries;
    try {
      entries = await fileSystem.readdir(directory, { withFileTypes: true });
    } catch (error) {
      if (error?.code === "ENOENT") continue;
      throw error;
    }
    const candidates = entries.filter((entry) => entry.isFile() &&
      (entry.name.endsWith(".json") || /^[a-f0-9]{64}\.json\.\d+\.[a-f0-9-]{36}\.tmp$/.test(entry.name)));
    await runBounded(candidates, concurrency, async (entry) => {
      const target = path.join(directory, entry.name);
      if (entry.name.endsWith(".tmp")) {
        try {
          if (now - (await fileSystem.stat(target)).mtimeMs > ttlMs) await removeFile(target, fileSystem);
        } catch (error) {
          if (error.code !== "ENOENT") throw error;
        }
        return;
      }
      const value = await readJson(target, fileSystem);
      const timestamp = Date.parse(value?.updatedAt ?? value?.lastHookAt ?? "");
      if (value?.schema !== STATE_SCHEMA || !Number.isFinite(timestamp) || now - timestamp > ttlMs) {
        await removeFile(target, fileSystem);
      }
    });
  }
}

export async function removeStateAndReceipt(targets, remove = removeFile) {
  await remove(targets.state);
  await remove(targets.receipt);
}

async function sessionSettings(home = process.env.HOME || process.env.USERPROFILE || homedir()) {
  try {
    const source = await fs.readFile(path.join(home, ".lyrastack/config.json"), "utf8");
    const config = JSON.parse(source.replace(/^\uFEFF/, ""));
    return config !== null && typeof config === "object" && !Array.isArray(config) &&
      (config.session_hook === undefined || config.session_hook === true) ? config : null;
  } catch (error) {
    return error.code === "ENOENT" ? {} : null;
  }
}

async function readSessionFiles(targets, fingerprint, now, ttlMs) {
  const state = await readJson(targets.state);
  const updated = Date.parse(state?.updatedAt ?? "");
  const stale = state?.schema !== STATE_SCHEMA || !Number.isFinite(updated) || now - updated > ttlMs;
  if (stale || state.active !== true || state.projectFingerprint !== fingerprint) {
    if (state && stale) await removeFile(targets.state);
    return { reason: "inactive-or-invalid-state" };
  }
  const receipt = await readJson(targets.receipt);
  const timestamp = Date.parse(receipt?.lastHookAt ?? "");
  if (
    receipt?.schema !== STATE_SCHEMA ||
    receipt?.projectFingerprint !== fingerprint ||
    !Number.isFinite(timestamp) ||
    now - timestamp > ttlMs
  ) {
    await removeFile(targets.state);
    return { reason: receipt ? "trusted-hook-receipt-invalid" : "trusted-hook-receipt-missing" };
  }
  return { state, receipt };
}

export async function readSession({ pluginData, sessionId, cwd, home, now = Date.now(), ttlMs = DEFAULT_TTL_MS }) {
  if (!await sessionSettings(home)) return { reason: "session-hook-disabled" };
  const targets = statePaths(pluginData, sessionId);
  const fingerprint = projectFingerprint(cwd);
  if (!targets || !fingerprint) return { reason: "stable-session-context-unavailable" };
  return await withSessionLock(targets, () => readSessionFiles(targets, fingerprint, now, ttlMs)) ??
    { reason: "inactive-or-invalid-state" };
}

export async function readActiveState(options) {
  return (await readSession(options)).state ?? null;
}

function stateValue(fingerprint, now, createdAt) {
  const timestamp = new Date(now).toISOString();
  return {
    schema: STATE_SCHEMA,
    active: true,
    createdAt: createdAt ?? timestamp,
    updatedAt: timestamp,
    projectFingerprint: fingerprint,
  };
}

function receiptValue(fingerprint, event, now) {
  return {
    schema: STATE_SCHEMA,
    event,
    lastHookAt: new Date(now).toISOString(),
    projectFingerprint: fingerprint,
  };
}

async function withSessionLock(targets, operation) {
  const lock = targets.state + ".lock";
  const token = randomUUID();
  const staging = lock + "." + token;
  try {
    await fs.mkdir(staging, { mode: 0o700 });
  } catch (error) {
    if (error.code === "ENOENT") return null;
    throw error;
  }
  let directory = staging;
  try {
    await fs.mkdir(path.join(staging, token));
    const deadline = Date.now() + 2000;
    for (;;) {
      try {
        await fs.rename(staging, lock);
        directory = lock;
        break;
      } catch (error) {
        if (!["EEXIST", "ENOTEMPTY", "EPERM", "EACCES"].includes(error.code) || Date.now() >= deadline) throw error;
        try {
          if (Date.now() - (await fs.lstat(lock)).mtimeMs > 30000) {
            const [owner] = await fs.readdir(lock);
            if (owner && /^[a-f0-9-]{36}$/.test(owner)) {
              const marker = path.join(lock, owner);
              if (Date.now() - (await fs.lstat(marker)).mtimeMs > 30000) await fs.rmdir(marker);
            }
            await fs.rmdir(lock);
          }
        } catch (conflict) {
          if (!["ENOENT", "ENOTEMPTY", "EEXIST", "EPERM", "EACCES"].includes(conflict.code)) throw conflict;
        }
        await new Promise(resolve => setTimeout(resolve, 10));
      }
    }
    return await operation();
  } finally {
    await fs.rmdir(path.join(directory, token));
    await fs.rmdir(directory).catch(error => {
      if (!["ENOENT", "ENOTEMPTY", "EEXIST"].includes(error.code)) throw error;
    });
  }
}

export async function handleHook(input, options = {}) {
  const settings = await sessionSettings(options.home);
  if (!settings) return null;
  const pluginData = options.pluginData ?? process.env.PLUGIN_DATA;
  const now = options.now ?? Date.now();
  const ttlMs = options.ttlMs ?? DEFAULT_TTL_MS;
  const targets = statePaths(pluginData, input?.session_id);
  const fingerprint = projectFingerprint(input?.cwd);
  if (!targets || !fingerprint) return null;

  const event = input?.hook_event_name;
  if (event === "Stop") {
    if (settings.require_verification !== true || input.stop_hook_active ||
        hasVerificationNote(input.last_assistant_message)) return null;
    const session = await withSessionLock(targets, () => readSessionFiles(targets, fingerprint, now, ttlMs));
    return session?.state ? {
      decision: "block",
      reason: "Include a Verification. / Verification: or 验证。 / 验证： note with the checks run and results, or explain why you could not run them.",
    } : null;
  }
  if (!["UserPromptSubmit", "SessionStart", "SessionEnd"].includes(event)) return null;
  if (event === "SessionStart" && !["resume", "compact"].includes(input.source)) return null;
  const action = event === "UserPromptSubmit" ? classifyPrompt(input.prompt) : "inactive";
  if (event === "SessionEnd" || action === "activate") await collectExpired(pluginData, now, ttlMs);
  if (action === "activate") await fs.mkdir(path.dirname(targets.state), { recursive: true, mode: 0o700 });
  const active = await withSessionLock(targets, async () => {
    if (action === "disable") {
      await removeStateAndReceipt(targets);
      return false;
    }
    const { state } = await readSessionFiles(targets, fingerprint, now, ttlMs);
    if (!state && action !== "activate") return false;
    await writeStateAndReceipt(
      targets,
      stateValue(fingerprint, now, state?.createdAt),
      receiptValue(fingerprint, event, now),
    );
    return true;
  });
  if (!active || event === "SessionEnd") return null;
  let additionalContext = "Poteto Mode is active for this session. Apply the $poteto-mode skill for this turn. Do not infer authority beyond the user request.";
  if (event === "SessionStart") {
    additionalContext = "Poteto Mode remains active for this resumed or compacted session. Apply the $poteto-mode skill. Do not infer authority beyond the user request.";
  } else if (action === "activate") {
    additionalContext = "Poteto sticky receipt: trusted session hook persisted this mode. The skill supplies the activation-turn behavior.";
  }
  return { hookSpecificOutput: { hookEventName: event, additionalContext } };
}

export async function readHookInput(stream = process.stdin) {
  let source = "";
  for await (const chunk of stream) source += chunk;
  if (!source.trim()) return null;
  try {
    return JSON.parse(source);
  } catch {
    return null;
  }
}

// The desktop host reports exit codes but may discard stderr. Never echo hook input or filesystem errors.
export async function runHook(handler) {
  if (!process.env.PLUGIN_DATA) {
    if (await sessionSettings()) process.exitCode = 12;
    return;
  }
  const input = await readHookInput().catch(() => null);
  if (!sessionKey(input?.session_id) || !validCwd(input?.cwd)) {
    if (await sessionSettings()) process.exitCode = 13;
    return;
  }
  try {
    const output = await handler(input);
    if (output) process.stdout.write(`${JSON.stringify(output)}\n`);
  } catch {
    process.exitCode = 14;
  }
}

if (isEntrypoint(import.meta.url)) {
  await runHook(handleHook);
}
