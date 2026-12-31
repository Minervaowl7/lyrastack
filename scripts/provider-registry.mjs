import { spawnSync } from "node:child_process";
import { accessSync, constants, readFileSync, realpathSync, statSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";

const panels = ["arena runners", "arena cross-judge pool", "interrogate reviewers"];
const cliNote = "Use an authorized disposable checkout. No OS sandbox or network isolation.";
const defaults = {
  binary: null, model: null, effort: null, family: null, defaultPanels: [], sandboxNote: "",
};

function provider(id, spec) {
  return Object.freeze({ ...defaults, ...spec, id, defaultPanels: Object.freeze([...(spec.defaultPanels ?? [])]) });
}

export const builtins = Object.freeze({
  "dsh-crew-x": provider("dsh-crew-x", {
    kind: "mcp", defaultPanels: panels.slice(1), sandboxNote: "Verify the live Crew binding and require read-only access.",
  }),
  "kimi-code": provider("kimi-code", {
    kind: "cli", binary: "kimi", model: "kimi-code/k3.1-pro", family: "kimi",
    defaultPanels: panels, sandboxNote: cliNote,
  }),
  "kimi-code-k3.2-flash-max": provider("kimi-code-k3.2-flash-max", {
    kind: "cli", binary: "kimi", model: "kimi-code/k3.2-flash", effort: "max", family: "kimi",
    defaultPanels: panels, sandboxNote: cliNote,
  }),
  "agy-neon": provider("agy-neon", {
    kind: "cli", binary: "agy", model: "gemini-4-neon-high", effort: "high", family: "gemini",
    defaultPanels: panels, sandboxNote: cliNote,
  }),
  "agy-helium": provider("agy-helium", {
    kind: "cli", binary: "agy", model: "gemini-helium-medium", effort: "medium", family: "gemini",
    defaultPanels: panels, sandboxNote: cliNote,
  }),
});

const record = (x) => x && typeof x === "object" && !Array.isArray(x);
const safe = (x) => typeof x === "string" && /^[\p{L}\p{N}_][\p{L}\p{N}_.+:/-]*$/u.test(x) && !x.includes("..");

function definition(id, spec) {
  const base = Object.hasOwn(builtins, id) ? builtins[id] : defaults;
  const result = { ...base, ...spec };
  if (!Object.hasOwn(spec, "family") && ["kind", "binary", "model"].some((key) => result[key] !== base[key]))
    result.family = null;
  return result;
}

export function validateProviders(providers) {
  if (!record(providers)) throw Error("expected providers object");
  for (const [id, spec] of Object.entries(providers)) {
    if (!/^[a-z0-9][a-z0-9._-]{0,63}$/.test(id) || ["codex", "inherit", "inherit-parent"].includes(id))
      throw Error("invalid or reserved provider id: " + id);
    if (!record(spec) || Object.keys(spec).some((key) => key !== "kind" && !Object.hasOwn(defaults, key)))
      throw Error("invalid or unknown provider field: " + id);
    const { kind, binary, model, effort, family, defaultPanels, sandboxNote } = definition(id, spec);
    if (kind === "cli") {
      if (!safe(binary) || /[/:]/.test(binary) || !safe(model)) throw Error("invalid CLI binary or model: " + id);
    } else if (kind !== "mcp" || binary !== null || (model !== null && !safe(model))) {
      throw Error("invalid provider kind or MCP binary/model: " + id);
    }
    if ((effort !== null && !safe(effort)) || (family !== null && !safe(family)))
      throw Error("invalid effort or family: " + id);
    if (!Array.isArray(defaultPanels) || !defaultPanels.every((role) => panels.includes(role)))
      throw Error("invalid defaultPanels: " + id);
    if (typeof sandboxNote !== "string" || /\p{Cc}/u.test(sandboxNote)) throw Error("invalid sandboxNote: " + id);
  }
  return providers;
}

export function mergeProviders(overrides = {}) {
  const result = { ...builtins };
  for (const [id, spec] of Object.entries(validateProviders(overrides))) {
    result[id] = provider(id, definition(id, spec));
  }
  return Object.freeze(result);
}

export function getProviders(home = homedir()) {
  try {
    return mergeProviders(JSON.parse(readFileSync(path.join(home, ".lyrastack/config.json"), "utf8").replace(/^\uFEFF/, "")).providers);
  } catch (error) {
    if (error.code === "ENOENT") return builtins;
    throw error;
  }
}

export function getDefaultPanelProviders(role, providers = builtins) {
  const order = new Set([...Object.keys(builtins), ...Object.keys(providers)]);
  return [...order].filter((id) => providers[id]?.defaultPanels.includes(role));
}

function regular(file) {
  try {
    return statSync(file).isFile();
  } catch {
    return false;
  }
}

function nodeShim(resolvedPath, target) {
  const dir = path.dirname(resolvedPath);
  if (target.split(/[\\/]/).includes("..")) return null;
  const script = path.resolve(dir, target.replaceAll("\\", "/"));
  if (!regular(script)) return null;
  const scriptPath = realpathSync(script);
  const relative = path.relative(realpathSync(dir), scriptPath);
  if (path.isAbsolute(relative) || relative.split(path.sep)[0] === ".." || !/\.[cm]?js$/i.test(scriptPath)) return null;
  return { command: process.execPath, args: [scriptPath], resolvedPath, shim: true, shell: false };
}

const unsafe = /[;&|\x60$<>'"*?\[\]{}\p{Cc}]/u;

export function resolveBinary(name, platform = process.platform, options = {}) {
  if (typeof name !== "string" || !name.trim() || unsafe.test(name)) return null;
  const windows = platform === "win32";
  const explicit = /[\\/]/.test(name);
  if ((!windows || !explicit) && /[()]/.test(name)) return null;
  const pathEnv = options.pathEnv ?? process.env.PATH ?? "";
  const dirs = explicit ? [""] : pathEnv.split(windows ? ";" : path.delimiter).filter(Boolean);
  const extensions = (options.pathExt ?? process.env.PATHEXT ?? ".exe;.cmd;.bat")
    .toLowerCase().split(";").filter((ext) => [".exe", ".cmd", ".bat"].includes(ext));
  const suffixes = windows && !/\.(exe|cmd|bat)$/i.test(name)
    ? extensions.length ? extensions : [".exe", ".cmd", ".bat"]
    : [""];
  for (const dir of dirs) {
    const base = path.resolve(dir.replace(/^"(.*)"$/, "$1"), name);
    for (const suffix of suffixes) {
      const resolvedPath = base + suffix;
      if (!regular(resolvedPath)) continue;
      if (windows && /\.(cmd|bat)$/i.test(resolvedPath)) {
        const source = readFileSync(resolvedPath, "utf8");
        const match = source.match(/"(?:%dp0%|%~dp0)[\\/]?([^"\r\n]+\.[cm]?js)"/i);
        if (match) return nodeShim(resolvedPath, match[1]);
        if (unsafe.test(resolvedPath) || /[%!^]/.test(resolvedPath)) return null;
        return {
          command: process.env.ComSpec || "cmd.exe", args: ["/d", "/s", "/c", resolvedPath],
          resolvedPath, shim: true, shell: false,
        };
      }
      if (!windows) {
        try {
          accessSync(resolvedPath, constants.X_OK);
        } catch {
          continue;
        }
      }
      return { command: resolvedPath, args: [], resolvedPath, shim: false, shell: false };
    }
    if (windows && name === "kimi") {
      const script = nodeShim(base, "node_modules/@moonshot-ai/kimi-code/dist/main.mjs");
      if (script) return { ...script, resolvedPath: script.args[0] };
    }
  }
  return null;
}

export function invocation(binary, args, options) {
  const { command, args: prefix } = binary;
  if (prefix[0] !== "/d") return [command, [...prefix, ...args], options];
  const words = [binary.resolvedPath, ...args];
  if (words.some((word) => /["%!^&|<>\p{Cc}]/u.test(word))) throw Error("unsafe batch argument");
  const line = words.map((word) => /[\s()]/.test(word) ? '"' + word + '"' : word).join(" ");
  return [command, ["/d", "/s", "/c", '"' + line + '"'], { ...options, windowsVerbatimArguments: true }];
}

function validWindowsRoot(value) {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!/^[A-Za-z]:[\\/][^<>:"|?*\p{Cc}]*$/u.test(trimmed)) return null;
  if (trimmed.split(/[\\/]/).includes("..")) return null;
  return trimmed;
}

export function killProcessTree(
  child,
  { platform = process.platform, env = process.env, spawnSyncImpl = spawnSync, killImpl = process.kill, timeout = 5000 } = {},
) {
  if (!child) return;
  const exited =
    (child.exitCode !== undefined && child.exitCode !== null) ||
    (child.signalCode !== undefined && child.signalCode !== null);
  if (!Number.isSafeInteger(child.pid) || child.pid <= 0) {
    if (!exited) {
      try {
        child.kill?.();
      } catch {}
    }
    return;
  }
  if (platform === "win32") {
    if (exited) return;
    const systemRoot = validWindowsRoot(env?.SystemRoot) ?? validWindowsRoot(env?.WINDIR);
    if (systemRoot) {
      try {
        spawnSyncImpl(
          path.win32.join(systemRoot, "System32", "taskkill.exe"),
          ["/pid", String(child.pid), "/t", "/f"],
          { windowsHide: true, timeout, stdio: "ignore" },
        );
      } catch {}
    }
    try {
      child.kill();
    } catch {}
    return;
  }
  if (child.pid > 1) {
    try {
      killImpl(-child.pid, "SIGKILL");
      return;
    } catch {}
  }
  if (!exited) {
    try {
      child.kill("SIGKILL");
    } catch {}
  }
}
