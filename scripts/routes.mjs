import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { homedir } from "node:os";
import { randomUUID } from "node:crypto";
import {
  lstatSync,
  closeSync,
  mkdirSync,
  openSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";

const singles = {
  "feature, refactoring": "strong",
  "bug-fix": "strong",
  "perf-issue": "deep",
  hillclimb: "deep",
  "judgment and prose": "strong",
  "hardest tasks": "deep",
  "how explorer": "fast",
  "how explainer": "strong",
  "why investigators": "fast",
  "why synthesizer": "strong",
  "reflect tooling": "fast",
  "reflect judgment, divergent, synthesizer": "strong",
  "swarm workers": "fast",
};
const judge = "arena cross-judge pool";
const crew = "dsh-crew-x";
const kimi = ["kimi-code", "kimi-code-k3.2-flash-max"];
const agy = ["agy-neon", "agy-helium"];
const external = [crew, ...kimi, ...agy];
const panels = {
  "architect runners": ["deep", "strong", "quick", "fast"],
  "arena runners": ["deep", "strong", "quick", ...kimi, ...agy],
  [judge]: [...external, "deep", "quick"],
  "interrogate reviewers": ["deep", "quick", ...external],
};
const inherit = "inherit-parent";
const all = { ...singles, ...panels };
const record = (x) => x && typeof x === "object" && !Array.isArray(x);
const label = (x) => typeof x === "string" && x.trim() && x === x.trim();
const check = (ok, message) => {
  if (!ok) throw Error(message);
};
const json = (file) => JSON.parse(readFileSync(file, "utf8").replace(/^\uFEFF/, ""));

function preset(args) {
  const { preset, strong, fast, budget = "large" } = args;
  check(["agystack", "native", "portable"].includes(preset), "choose agystack, native or portable");
  const scale = ["medium", "high", "xhigh", "max"];
  const top = ["small", "medium", "large", "unlimited"].indexOf(budget);
  check(top >= 0, "invalid budget");
  const pair = (model, offset) => ({ model, reasoning_effort: scale[Math.max(0, top - offset)] });
  if (preset !== "portable") check(label(strong) && label(fast), "supply both --strong and --fast");
  const tiers = { deep: pair(strong, 0), strong: pair(strong, 1), quick: pair(fast, 1), fast: pair(fast, 2) };
  const pick = (tier) => (preset === "portable" ? inherit : (tiers[tier] ?? tier));
  return Object.fromEntries(
    Object.entries(all).map(([role, value]) => [
      role,
      Array.isArray(value)
        ? value.filter((t) => preset === "agystack" || !external.includes(t)).map(pick)
        : pick(value),
    ]),
  );
}

function validate(roles, patch = false) {
  check(record(roles), "expected roles object");
  for (const [role, value] of Object.entries(roles)) {
    check(Object.hasOwn(all, role), "unknown workflow role: " + role);
    if (patch && value === null) continue;
    const panel = Object.hasOwn(panels, role);
    check(panel ? Array.isArray(value) && value.length : !Array.isArray(value), "wrong seat count for " + role);
    for (const seat of panel ? value : [value]) {
      if (seat === inherit || (panel && external.includes(seat))) continue;
      check(
        record(seat) && Object.keys(seat).length === 2 && label(seat.model) && label(seat.reasoning_effort),
        "expected explicit model and reasoning_effort for " + role,
      );
    }
  }
  return roles;
}

function layer(file, patch = false) {
  let config;
  try {
    config = json(file);
  } catch (err) {
    if (!patch && err.code === "ENOENT") return {};
    throw err;
  }
  check(config?.version === 1 && Object.keys(config).length === 2, "expected version 1 and roles in " + file);
  return validate(config.roles, patch);
}

function resolve(role, roles, models, args) {
  check(Object.hasOwn(all, role), "unknown workflow role");
  const configured = Object.hasOwn(roles, role);
  const warnings = [];
  const seats = [];
  const families = args.families ? json(args.families) : {};
  check(record(families), "expected external family map");
  for (const item of configured ? [roles[role]].flat() : []) {
    let seat;
    if (item === inherit) seat = { provider: "inherit" };
    else if (external.includes(item)) seat = { provider: item, family: families[item] };
    else {
      const match = models.get(item.model);
      if (!match?.reasoning_efforts.includes(item.reasoning_effort)) {
        warnings.push("unavailable model or effort: " + item.model + " / " + item.reasoning_effort);
        continue;
      }
      seat = { provider: "codex", ...item, family: match.family };
    }
    if (role === judge) {
      if (!label(args.family) || !label(seat.family) || seat.family.toLowerCase() === args.family.toLowerCase()) {
        warnings.push("judge excluded: inherited, same family or missing evidence");
        continue;
      }
      seats.push(seat);
      break;
    }
    seats.push(seat);
  }
  return { role, configured, seats, warnings };
}

function save(file, patch) {
  const dir = path.dirname(file);
  check(
    !lstatSync(dir, { throwIfNoEntry: false })?.isSymbolicLink() &&
      !lstatSync(file, { throwIfNoEntry: false })?.isSymbolicLink(),
    "refusing redirected settings",
  );
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const lock = file + ".lock";
  const temp = file + "." + randomUUID();
  const fd = openSync(lock, "wx", 0o600);
  try {
    const roles = layer(file);
    const before = JSON.stringify(roles);
    for (const [role, value] of Object.entries(patch)) {
      if (value === null) delete roles[role];
      else roles[role] = value;
    }
    const data = JSON.stringify({ version: 1, roles }, null, 2) + "\n";
    if (JSON.stringify(roles) !== before) {
      writeFileSync(temp, data, { flag: "wx", mode: 0o600 });
      renameSync(temp, file);
    }
    return { file, roles };
  } finally {
    closeSync(fd);
    rmSync(lock);
    rmSync(temp, { force: true });
  }
}

function main() {
  const keys = [
    "scope",
    "file",
    "models",
    "role",
    "family",
    "families",
    "project-root",
    "user-home",
    "preset",
    "strong",
    "fast",
    "budget",
  ];
  const { positionals, values: args } = parseArgs({
    allowPositionals: true,
    options: Object.fromEntries(keys.map((key) => [key, { type: "string" }])),
  });
  const [cmd] = positionals;
  check(
    positionals.length === 1 && ["show", "resolve", "apply", "preview"].includes(cmd),
    "expected show, resolve, preview or apply",
  );
  const paths = {
    user: path.resolve(args["user-home"] ?? homedir(), ".lyrastack/config.json"),
    project: path.resolve(args["project-root"] ?? process.cwd(), ".lyrastack/config.json"),
  };
  const models = new Map();
  const catalog = args.models ? json(args.models) : [];
  check(Array.isArray(catalog), "expected model list");
  for (const m of catalog) {
    check(
      label(m?.slug) &&
        !models.has(m.slug) &&
        Array.isArray(m.reasoning_efforts) &&
        m.reasoning_efforts.every(label),
      "invalid or duplicate catalog record",
    );
    models.set(m.slug, m);
  }
  if (cmd === "resolve" || cmd === "show") {
    const user = layer(paths.user);
    const project = layer(paths.project);
    const roles = { ...user, ...project };
    return cmd === "show" ? { paths, user, project, roles } : resolve(args.role, roles, models, args);
  }
  check(Boolean(args.file) !== Boolean(args.preset), "provide either --file or --preset");
  const patch = args.file ? layer(args.file, true) : validate(preset(args));
  for (const value of Object.values(patch).flat()) {
    if (record(value))
      check(
        models.get(value.model)?.reasoning_efforts.includes(value.reasoning_effort),
        "unsupported or unverified pair: " + value.model + " / " + value.reasoning_effort,
      );
  }
  if (cmd === "preview") return { version: 1, roles: patch };
  check(Object.hasOwn(paths, args.scope), "choose --scope user or project");
  if (args.scope === "project") check(label(args["project-root"]), "supply --project-root for project writes");
  return save(paths[args.scope], patch);
}

export function userReviewers(home = homedir()) {
  return layer(path.join(home, ".lyrastack/config.json"))["interrogate reviewers"] ?? [];
}

if (process.argv[1] === fileURLToPath(import.meta.url))
  try {
    console.log(JSON.stringify(main(), null, 2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
