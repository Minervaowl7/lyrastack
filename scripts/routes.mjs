import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { homedir } from "node:os";
import { randomUUID } from "node:crypto";
import {
  closeSync, lstatSync, mkdirSync, openSync, readFileSync, realpathSync, renameSync, rmSync, writeFileSync,
} from "node:fs";
import path from "node:path";
import { getDefaultPanelProviders, mergeProviders, validateProviders } from "./provider-registry.mjs";

const singles = {
  "feature, refactoring": "strong",
  "bug-fix": "strong",
  "perf-issue": "deep",
  hillclimb: "autonomous",
  "judgment and prose": "strong",
  "hardest tasks": "autonomous",
  "swarm workers": "fast",
};
const judge = "arena cross-judge pool";
const panels = {
  "arena runners": ["deep", "strong", "quick"],
  [judge]: ["deep", "quick"],
  "interrogate reviewers": ["deep", "quick"],
};
const retired = new Set([
  "how explorer", "how explainer", "why investigators", "why synthesizer", "reflect tooling",
  "reflect judgment, divergent, synthesizer", "architect runners",
]);
const inherit = "inherit-parent";
const all = { ...singles, ...panels };
const record = (x) => x && typeof x === "object" && !Array.isArray(x);
const label = (x) => typeof x === "string" && x.trim() && x === x.trim();
const check = (ok, message) => {
  if (!ok) throw Error(message);
};
const json = (file) => JSON.parse(readFileSync(file, "utf8").replace(/^\uFEFF/, ""));

export function isRetiredWorkflowRole(role) {
  return retired.has(role);
}

function preset(args, models, providers, warnings) {
  const { preset, strong, fast, budget = "large" } = args;
  check(["agystack", "native", "portable"].includes(preset), "choose agystack, native or portable");
  const fullScale = ["low", "medium", "high", "xhigh", "max", "ultra", "persistent"];
  const boundedScale = fullScale.slice(0, -1);
  const top = ["small", "medium", "large", "unlimited"].indexOf(budget) + 1;
  check(top > 0, "invalid budget");
  if (preset !== "portable") check(label(strong) && label(fast), "supply both --strong and --fast");
  function pair(model, offset, scale = boundedScale) {
    if (preset === "portable") return inherit;
    const supported = models.get(model)?.reasoning_efforts;
    let target;
    let effort;
    if (budget === "unlimited") {
      const floor = 1;
      const highest = scale.findLastIndex((value, idx) => idx >= floor && supported?.includes(value));
      target = offset === 0 ? Math.max(top, highest) : Math.max(floor, (highest >= floor ? highest : top) - offset);
      effort = scale.slice(floor, target + 1).findLast(value => supported?.includes(value)) ??
        scale.slice(floor).find(value => supported?.includes(value)) ??
        scale[target];
    } else {
      const low = budget === "small" && offset === 2 && supported?.includes("low");
      target = low ? 0 : Math.max(1, top - offset);
      effort = scale.slice(0, target + 1).findLast(value => supported?.includes(value)) ?? scale[target];
    }
    if (effort !== scale[target]) warnings.add("clamped " + model + " effort from " + scale[target] + " to " + effort);
    return { model, reasoning_effort: effort };
  }
  const tiers = {
    autonomous: pair(strong, 0, fullScale),
    deep: pair(strong, 0),
    strong: pair(strong, 1),
    quick: pair(fast, 1),
    fast: pair(fast, 2),
  };
  const roles = {};
  for (const [role, tier] of Object.entries(singles)) roles[role] = tiers[tier];
  for (const [role, list] of Object.entries(panels)) {
    let native = list.map((tier) => tiers[tier]);
    if (role === "arena runners" && preset !== "portable" && budget === "unlimited") {
      const seen = new Set();
      native = native.filter((seat) => {
        const key = `${seat.model}\0${seat.reasoning_effort}`;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
    }
    const external = preset === "agystack" ? getDefaultPanelProviders(role, providers) : [];
    roles[role] = role === judge ? [...external, ...native] : [...native, ...external];
  }
  return roles;
}

function validate(roles, providers, { patch, allowEmpty, scope } = {}) {
  check(record(roles), "expected roles object");
  for (const [role, value] of Object.entries(roles)) {
    check(Object.hasOwn(all, role), "unknown workflow role: " + role);
    if (patch && value === null) continue;
    const panel = Object.hasOwn(panels, role);
    check(panel ? Array.isArray(value) && (allowEmpty || value.length) : !Array.isArray(value), "wrong seat count for " + role);
    for (const seat of panel ? value : [value]) {
      if (seat === inherit || (panel && typeof seat === "string" && Object.hasOwn(providers, seat))) continue;
      check(
        record(seat) && label(seat.model) && label(seat.reasoning_effort) &&
          Object.keys(seat).every(key => ["model", "reasoning_effort", "service_tier"].includes(key)) &&
          (!("service_tier" in seat) || (scope !== "project" && label(seat.service_tier))),
        "expected explicit model and reasoning_effort for " + role,
      );
    }
  }
  return roles;
}

function checkSettingsPath(file, scope) {
  check(scope === "user" || !stat(path.dirname(file))?.isSymbolicLink(), "refusing redirected settings directory");
  check(!stat(file)?.isSymbolicLink(), "refusing redirected settings");
}

function layer(file, scope, deprecatedRoles, patch = false) {
  if (scope === "project") checkSettingsPath(file, scope);
  let config;
  try {
    config = json(file);
  } catch (err) {
    if (!patch && err.code === "ENOENT") return { version: 1, roles: {} };
    throw err;
  }
  check(config?.version === 1 && record(config.roles), "expected version 1 and roles in " + file);
  for (const key of Object.keys(config)) {
    check(["version", "roles", "defaultsVersion", "session_hook", "require_verification", "providers"].includes(key), "unknown config key: " + key);
  }
  if ("defaultsVersion" in config)
    check(Number.isInteger(config.defaultsVersion) && config.defaultsVersion > 0, "invalid defaultsVersion");
  if ("session_hook" in config) check(typeof config.session_hook === "boolean", "invalid session_hook");
  if ("require_verification" in config)
    check(scope === "user" && typeof config.require_verification === "boolean", "expected user verification setting");
  if ("providers" in config) check(scope === "user", "providers allowed in user config only");
  for (const role of Object.keys(config.roles)) {
    if (!isRetiredWorkflowRole(role)) continue;
    deprecatedRoles.add(role);
    delete config.roles[role];
  }
  return config;
}

function migration(deprecatedRoles) {
  return {
    deprecatedRoles: [...deprecatedRoles],
    warnings: Array.from(deprecatedRoles, (role) => "deprecated workflow role ignored: " + role),
  };
}

function resolve(role, roles, models, providers, deprecatedRoles, args) {
  if (isRetiredWorkflowRole(role)) {
    deprecatedRoles.add(role);
    return { role, configured: false, deprecated: true, seats: [], ...migration(deprecatedRoles) };
  }
  check(Object.hasOwn(all, role), "unknown workflow role");
  const configured = Object.hasOwn(roles, role);
  const result = { role, configured, seats: [], ...migration(deprecatedRoles) };
  const { seats, warnings } = result;
  const families = args.families ? json(args.families) : {};
  check(record(families), "expected family map");
  for (const item of configured ? [roles[role]].flat() : []) {
    let seat;
    if (item === inherit) seat = { provider: "inherit" };
    else if (typeof item === "string") {
      const family = Object.hasOwn(families, item) ? families[item] : providers[item].family;
      seat = { provider: item, family: label(family) ? family : null };
    } else if (!models.size) {
      if (args["strict-catalog"] || item.service_tier) {
        warnings.push("catalog unavailable; dropped unverified seat: " + item.model);
        continue;
      }
      warnings.push("catalog unavailable; seat not verified against live host catalog");
      seat = { provider: "codex", ...item, family: null, verified: false };
    } else {
      const match = models.get(item.model);
      if (item.service_tier && !match?.service_tiers?.includes(item.service_tier)) {
        warnings.push("unavailable service tier: " + item.service_tier);
        continue;
      }
      if (!match?.reasoning_efforts.includes(item.reasoning_effort)) {
        warnings.push("unavailable model or effort: " + item.model + " / " + item.reasoning_effort);
        continue;
      }
      seat = { provider: "codex", ...item, family: Object.hasOwn(families, item.model) ? families[item.model] : match.family ?? null, verified: true };
    }
    if (role === judge && (!label(args.family) || !label(seat.family) || seat.family.toLowerCase() === args.family.toLowerCase())) {
      warnings.push("judge excluded: inherited, same family or missing evidence");
      continue;
    }
    seats.push(seat);
    if (role === judge) break;
  }
  return result;
}

function deadOwner(lock) {
  let pid;
  try {
    pid = json(lock)?.pid;
  } catch {
    return false;
  }
  if (!Number.isSafeInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return false;
  } catch (error) {
    return error.code === "ESRCH";
  }
}

const stat = (file) => lstatSync(file, { throwIfNoEntry: false });

export function acquireLock(lock) {
  let fd;
  try {
    fd = openSync(lock, "wx", 0o600);
  } catch (error) {
    if (error.code !== "EEXIST") throw error;
    const info = stat(lock);
    check(!info?.isSymbolicLink(), "refusing redirected lock");
    if (!info?.isFile() || (Date.now() - info.mtimeMs <= 30_000 && !deadOwner(lock))) throw error;
    const current = stat(lock);
    if (current?.ino !== info.ino || current.mtimeMs !== info.mtimeMs) throw error;
    rmSync(lock);
    fd = openSync(lock, "wx", 0o600);
  }
  const owner = JSON.stringify({ pid: process.pid, createdAt: Date.now() });
  try {
    writeFileSync(fd, owner);
  } catch (error) {
    rmSync(lock, { force: true });
    throw error;
  } finally {
    closeSync(fd);
  }
  return () => {
    if (stat(lock)?.isFile() && readFileSync(lock, "utf8") === owner) rmSync(lock);
  };
}

function rename(from, to) {
  for (let attempt = 0; ; attempt++) {
    try {
      return renameSync(from, to);
    } catch (error) {
      if (process.platform !== "win32" || !["EPERM", "EBUSY", "EACCES"].includes(error.code) || attempt >= 7) throw error;
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 4 * 2 ** attempt);
    }
  }
}

function save(file, scope, prepare) {
  const dir = path.dirname(file);
  const lock = file + ".lock";
  checkSettingsPath(file, scope);
  check(!stat(lock)?.isSymbolicLink(), "refusing redirected settings");
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const temp = file + "." + randomUUID();
  const release = acquireLock(lock);
  try {
    const { config, warnings } = prepare();
    const data = JSON.stringify(config, null, 2) + "\n";
    if (!stat(file) || readFileSync(file, "utf8") !== data) {
      writeFileSync(temp, data, { flag: "wx", mode: 0o600 });
      rename(temp, file);
    }
    return { file, ...config, warnings };
  } finally {
    try {
      rmSync(temp, { force: true });
    } finally {
      release();
    }
  }
}

function main() {
  const keys = [
    "scope", "file", "models", "role", "family", "families", "project-root", "user-home", "preset", "strong", "fast", "budget",
  ];
  const { positionals, values: args } = parseArgs({
    allowPositionals: true,
    options: {
      ...Object.fromEntries(keys.map((key) => [key, { type: "string" }])),
      "strict-catalog": { type: "boolean" },
    },
  });
  const [cmd] = positionals;
  check(
    positionals.length === 1 && ["show", "resolve", "apply", "preview"].includes(cmd),
    "expected show, resolve, preview or apply",
  );
  for (const root of [args["user-home"], args["project-root"]])
    check(!root?.split(/[\\/]/).includes(".."), "refusing path traversal");
  const paths = {
    user: path.resolve(args["user-home"] ?? homedir(), ".lyrastack/config.json"),
    project: path.resolve(args["project-root"] ?? process.cwd(), ".lyrastack/config.json"),
  };
  const models = new Map();
  const catalog = args.models === undefined ? [] : json(args.models);
  check(Array.isArray(catalog), "expected model list");
  for (const m of catalog) {
    check(
      label(m?.slug) && !models.has(m.slug) && Array.isArray(m.reasoning_efforts) && m.reasoning_efforts.every(label) &&
        (m.service_tiers === undefined || (Array.isArray(m.service_tiers) && m.service_tiers.every(label))),
      "invalid or duplicate catalog record",
    );
    models.set(m.slug, m);
  }
  if (cmd === "resolve" || cmd === "show") {
    const deprecated = new Set();
    const settings = layer(paths.user, "user", deprecated);
    const providers = mergeProviders(settings.providers);
    const user = validate(settings.roles, providers);
    const project = validate(layer(paths.project, "project", deprecated).roles, providers, { scope: "project" });
    const roles = { ...user, ...project };
    return cmd === "show" ? { paths, user, project, roles, ...migration(deprecated) }
      : resolve(args.role, roles, models, providers, deprecated, args);
  }
  check(Boolean(args.file) !== Boolean(args.preset), "provide either --file or --preset");
  check(!args.file || args.budget === undefined, "--budget applies to presets only; set each effort in --file");
  const scope = args.scope ?? (cmd === "preview" ? "user" : undefined);
  check(Object.hasOwn(paths, scope), "choose --scope user or project");
  function prepare() {
    const deprecated = new Set();
    const user = layer(paths.user, "user", scope === "user" ? deprecated : new Set());
    const config = scope === "user" ? user : layer(paths.project, scope, deprecated);
    const providers = mergeProviders(user.providers);
    validate(config.roles, providers, { scope });
    const warnings = new Set();
    const ignored = new Set();
    const patch = args.file ? layer(args.file, scope, ignored, true) : { version: 1 };
    if ("providers" in patch) patch.providers = { ...user.providers, ...validateProviders(patch.providers) };
    const merged = patch.providers ? mergeProviders(patch.providers) : providers;
    if (args.preset) patch.roles = preset(args, models, merged, warnings);
    validate(patch.roles, merged, { patch: true, scope });
    for (const value of Object.values(patch.roles).flat()) {
      if (!record(value)) continue;
      if (cmd === "preview" && args.models === undefined && !args["strict-catalog"]) {
        warnings.add("catalog not supplied; Codex pairs are unverified");
      } else {
        check(
          models.get(value.model)?.reasoning_efforts.includes(value.reasoning_effort) &&
            (!value.service_tier || models.get(value.model).service_tiers?.includes(value.service_tier)),
          "unsupported or unverified pair: " + value.model + " / " + value.reasoning_effort,
        );
      }
    }
    const removedRoles = [...deprecated];
    for (const role of deprecated) warnings.add(scope + " removes deprecated workflow role: " + role);
    for (const role of ignored) warnings.add("patch ignores deprecated workflow role: " + role);
    for (const [role, value] of Object.entries(patch.roles)) {
      if (value !== null) config.roles[role] = value;
      else if (Object.hasOwn(config.roles, role)) {
        removedRoles.push(role);
        warnings.add(scope + " removes workflow role: " + role);
        delete config.roles[role];
      }
    }
    if (cmd === "preview") {
      if (removedRoles.length || ignored.size) {
        patch.scope = scope;
        patch.deprecatedRoles = [...new Set([...deprecated, ...ignored])];
        patch.removedRoles = removedRoles;
        patch.resultingRoles = config.roles;
      }
      if (warnings.size) patch.warnings = [...warnings];
      return patch;
    }
    return {
      config: { ...config, ...patch, defaultsVersion: 2, roles: config.roles },
      warnings: [...warnings],
    };
  }
  if (cmd === "preview") return prepare();
  if (scope === "project") check(label(args["project-root"]), "supply --project-root for project writes");
  return save(paths[scope], scope, prepare);
}

export function readWorkflowLayer(root, scope, providers, preview = false) {
  const deprecated = new Set();
  const config = layer(path.join(root, ".lyrastack/config.json"), scope, deprecated);
  const registry = providers ?? mergeProviders(config.providers);
  validate(config.roles, registry, { allowEmpty: preview, scope });
  return { roles: config.roles, session_hook: config.session_hook, providers: registry, ...migration(deprecated) };
}

export function workflowSeats(role, projectRoot, home = homedir()) {
  check(Object.hasOwn(all, role), "unknown workflow role");
  const user = readWorkflowLayer(home, "user", undefined, true);
  const project = projectRoot && readWorkflowLayer(projectRoot, "project", user.providers, true);
  const value = project?.roles[role] ?? user.roles[role];
  return { configured: value !== undefined, seats: [value ?? []].flat(), providers: user.providers };
}

export function userReviewers(home = homedir()) {
  return readWorkflowLayer(home, "user").roles["interrogate reviewers"] ?? [];
}

function canonical(p) {
  try {
    return realpathSync(p);
  } catch {
    return path.resolve(p);
  }
}

if (process.argv[1] && canonical(process.argv[1]) === canonical(fileURLToPath(import.meta.url)))
  try {
    console.log(JSON.stringify(main(), null, 2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
