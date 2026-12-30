import assert from "node:assert/strict";
import { test } from "node:test";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

import { normalizeModels } from "../scripts/host-query.mjs";
import { userReviewers, workflowSeats } from "../scripts/routes.mjs";

function fixture(t, catalog = true) {
  const root = mkdtempSync(path.join(tmpdir(), "lyra-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const file = (name, data) => {
    const p = path.join(root, name);
    writeFileSync(p, JSON.stringify(data));
    return p;
  };
  const models = file(
    "models.json",
    ["a", "b"].map((slug) => ({
      slug,
      family: slug,
      reasoning_efforts: ["medium", "high", "xhigh"],
    })),
  );
  function run(cmd, ...args) {
    const r = spawnSync(
      process.execPath,
      [
        fileURLToPath(new URL("../scripts/routes.mjs", import.meta.url)),
        cmd,
        "--user-home",
        root,
        "--project-root",
        path.join(root, "project"),
        ...(catalog ? ["--models", models] : []),
        ...args,
      ],
      { encoding: "utf8" },
    );
    if (r.status) throw Error(r.stderr);
    return JSON.parse(r.stdout);
  }
  const apply = (scope, roles) => run("apply", "--scope", scope, "--file", file("patch", { version: 1, roles }));
  const resolve = (name, ...args) => run("resolve", "--role", name, ...args);
  const preset = ["--preset", "agystack", "--strong", "a", "--fast", "b"];
  return { file, run, apply, resolve, preset, models, root };
}

test("preview, save and override one of ten roles without replacing siblings", (t) => {
  const { run, apply, resolve, preset, root } = fixture(t);
  const plan = run("preview", ...preset);
  assert.equal(Object.keys(plan.roles).length, 10);
  assert.equal(Object.values(plan.roles).filter(Array.isArray).length, 3);
  assert.equal(existsSync(path.join(root, ".lyrastack")), false);
  assert.equal(resolve("bug-fix").configured, false);
  run("apply", "--scope", "user", ...preset);
  assert.deepEqual(
    resolve("arena runners").seats.map((s) => s.provider),
    ["codex", "codex", "codex", "kimi-code", "kimi-code-k3.2-flash-max", "agy-neon", "agy-helium"],
  );
  assert.equal(resolve("interrogate reviewers").seats[2].provider, "dsh-crew-x");
  assert.deepEqual(
    resolve("interrogate reviewers").seats.slice(-2).map((seat) => seat.provider),
    ["agy-neon", "agy-helium"],
  );
  assert.throws(() => apply("project", { "bug-fix": "agy-neon" }), /explicit model/);
  apply("project", { "bug-fix": "inherit-parent" });
  assert.equal(resolve("bug-fix").seats[0].provider, "inherit");
  assert.equal(resolve("swarm workers").seats[0].model, "b");
  apply("project", { "bug-fix": null });
  assert.equal(resolve("bug-fix").seats[0].model, "a");
});

test("judge is one verified outside-family seat in preference order", (t) => {
  const { run, resolve, preset, file } = fixture(t);
  run("apply", "--scope", "user", ...preset);
  const judge = (...args) => resolve("arena cross-judge pool", ...args).seats;
  assert.deepEqual(judge(), []);
  const pick = (...args) => judge("--family", ...args).map((seat) => seat.provider);
  assert.deepEqual(pick("a"), ["kimi-code"]);
  assert.deepEqual(pick("KIMI"), ["agy-neon"]);
  assert.deepEqual(pick("gemini"), ["kimi-code"]);
  assert.deepEqual(pick("a", "--families", file("crew", { "dsh-crew-x": "other" })), ["dsh-crew-x"]);
  assert.deepEqual(pick("a", "--families", file("families", {
    "kimi-code": null, "kimi-code-k3.2-flash-max": "A", "agy-neon": "a",
  })), ["agy-helium"]);
  const external = Object.fromEntries(["kimi-code", "kimi-code-k3.2-flash-max", "agy-neon", "agy-helium"].map((id) => [id, null]));
  assert.deepEqual(judge("--family", "a", "--families", file("none", external)).map((s) => s.model), ["b"]);
  file("models.json", ["a", "b"].map((slug) => ({ slug, reasoning_efforts: ["high", "xhigh"] })));
  assert.deepEqual(pick("a", "--families", file("unknown", external)), []);
});

test("rebound providers require fresh family evidence to cross-judge", (t) => {
  const { run, resolve, file } = fixture(t);
  const role = "arena cross-judge pool";
  const providers = { "kimi-code": { binary: "proxy" }, "agy-neon": { model: "other" } };
  const patch = file("providers", { version: 1, roles: { [role]: Object.keys(providers) }, providers });
  run("apply", "--scope", "user", "--file", patch);
  const judge = (...args) => resolve(role, "--family", "parent", ...args).seats;
  assert.deepEqual(judge(), []);
  assert.deepEqual(judge("--families", file("proof", { "agy-neon": "outside" })),
    [{ provider: "agy-neon", family: "outside" }]);
});

test("bad profiles fail before changing the existing layer", (t) => {
  const { apply, resolve, file, root } = fixture(t);
  apply("user", { "bug-fix": { model: "a", reasoning_effort: "high" } });
  const saved = path.join(root, ".lyrastack", "config.json");
  const before = readFileSync(saved);
  for (const role of [
    { bug: "inherit-parent" },
    { "bug-fix": "kimi-code" },
    { "bug-fix": [] },
    { "arena runners": [] },
    { "bug-fix": { model: "x", reasoning_effort: "high" } },
    { "bug-fix": { model: "a", reasoning_effort: "max" } },
  ])
    assert.throws(() => apply("user", role));
  assert.deepEqual(readFileSync(saved), before);
  file("models.json", []);
  assert.equal(resolve("bug-fix").seats[0].verified, false);
  assert.deepEqual(resolve("bug-fix", "--strict-catalog").seats, []);
});

test("portable preset needs no models and never selects inherited judges", (t) => {
  const { run, resolve } = fixture(t);
  run("apply", "--scope", "user", "--preset", "portable");
  assert.equal(resolve("arena runners").seats.length, 3);
  assert.deepEqual(resolve("arena cross-judge pool", "--family", "a").seats, []);
});

test("native budgets honor the ceiling and never dispatch outside the host", (t) => {
  const { run, preset } = fixture(t);
  const args = ["--preset", "native", ...preset.slice(2)];
  for (const [budget, expected] of [
    ["small", "medium"],
    ["medium", "high"],
    ["large", "xhigh"],
  ]) {
    const { roles } = run("preview", ...args, "--budget", budget);
    assert.equal(roles.hillclimb.reasoning_effort, expected);
    assert.ok(
      Object.values(roles)
        .flat()
        .every((seat) => ["a", "b"].includes(seat.model)),
    );
  }
  const unlimited = run("preview", ...args, "--budget", "unlimited");
  assert.equal(unlimited.roles.hillclimb.reasoning_effort, "xhigh");
  assert.match(unlimited.warnings.join(), /clamped.*max.*xhigh/);
});

test("a held lock blocks even a valid change and leaves the active file intact", (t) => {
  const { apply, resolve, root } = fixture(t);
  apply("user", { "bug-fix": "inherit-parent" });
  const lock = path.join(root, ".lyrastack", "config.json.lock");
  writeFileSync(lock, "active");
  assert.throws(() => apply("user", { "bug-fix": null }), /EEXIST/);
  assert.equal(readFileSync(lock, "utf8"), "active");
  assert.equal(resolve("bug-fix").seats[0].provider, "inherit");
});

test("every configured role is named in its consuming workflow", (t) => {
  const { run, preset } = fixture(t);
  const keys = Object.keys(run("preview", ...preset).roles);
  const sources = ["swarm", "arena", "interrogate"]
    .map((name) => name + "/SKILL.md")
    .concat(
      "poteto-mode/references/worker-principles.md",
      ["feature", "refactoring", "bug-fix", "perf-issue", "hillclimb"].map(
        (name) => "poteto-mode/playbooks/" + name + ".md",
      ),
    )
    .map((file) => readFileSync(new URL("../skills/" + file, import.meta.url), "utf8"));
  for (const key of keys)
    assert.ok(
      sources.some((text) => text.includes("`" + key + "`")),
      key,
    );
});

test("legacy roles are ignored per layer, reported once and removed only on a write to that layer", (t) => {
  const { run, apply, resolve, root, file } = fixture(t);
  const retired = [
    "how explorer", "how explainer", "why investigators", "why synthesizer", "reflect tooling",
    "reflect judgment, divergent, synthesizer", "architect runners",
  ];
  const roles = run("preview", "--preset", "portable").roles;
  for (const role of retired) roles[role] = role === "architect runners" ? ["inherit-parent"] : "inherit-parent";
  const providers = { reviewer: { kind: "mcp", defaultPanels: ["interrogate reviewers"] } };
  roles["interrogate reviewers"] = ["reviewer"];
  mkdirSync(path.join(root, ".lyrastack"));
  mkdirSync(path.join(root, "project/.lyrastack"), { recursive: true });
  const user = file(".lyrastack/config.json", { version: 1, defaultsVersion: 1, session_hook: false, providers, roles });
  const project = file("project/.lyrastack/config.json", { version: 1, roles: { "how explorer": "inherit-parent" } });
  assert.deepEqual(userReviewers(root), ["reviewer"]);
  const show = run("show");
  assert.equal(Object.keys(show.roles).length, 10);
  assert.deepEqual(show.project, {});
  for (const result of [show, resolve("bug-fix"), resolve("how explorer")]) {
    assert.deepEqual(result.deprecatedRoles, retired);
    for (const role of retired) assert.ok(result.warnings.some((warning) => warning.includes(role)));
  }
  const deprecated = resolve("architect runners");
  assert.equal(deprecated.deprecated, true);
  assert.equal(deprecated.configured, false);
  assert.deepEqual(deprecated.seats, []);
  assert.throws(() => resolve("bug"), /unknown workflow role/);
  const load = (name) => JSON.parse(readFileSync(name, "utf8"));
  assert.equal(Object.keys(load(user).roles).length, 17);
  apply("user", {});
  const saved = load(user);
  assert.equal(saved.defaultsVersion, 2);
  assert.equal(saved.session_hook, false);
  assert.deepEqual(saved.providers, providers);
  assert.deepEqual(saved.roles, show.user);
  assert.ok(load(project).roles["how explorer"]);
  apply("project", {});
  assert.deepEqual(load(project), { version: 1, roles: {}, defaultsVersion: 2 });
  assert.deepEqual(run("show").deprecatedRoles, []);
  assert.equal(resolve("how explorer").deprecated, true);
});

test("preview identifies only the chosen layer's removals and matches apply", (t) => {
  const { root, file, run } = fixture(t);
  mkdirSync(path.join(root, ".lyrastack"));
  mkdirSync(path.join(root, "project/.lyrastack"), { recursive: true });
  const user = file(".lyrastack/config.json", { version: 1, roles: { "how explorer": "inherit-parent" } });
  const project = file("project/.lyrastack/config.json", {
    version: 1, session_hook: false,
    roles: { "why investigators": "inherit-parent", "bug-fix": "inherit-parent", hillclimb: "inherit-parent" },
  });
  const original = [user, project].map((p) => readFileSync(p));
  const patch = file("patch", { version: 1, roles: {
    "bug-fix": null, "hardest tasks": null, "reflect tooling": "inherit-parent", "swarm workers": "inherit-parent",
  } });
  const args = ["--scope", "project", "--file", patch];
  const plan = run("preview", ...args);
  assert.equal(plan.scope, "project");
  assert.deepEqual(plan.removedRoles, ["why investigators", "bug-fix"]);
  assert.deepEqual(plan.deprecatedRoles, ["why investigators", "reflect tooling"]);
  assert.match(plan.warnings.join(), /project.*why investigators/);
  assert.match(plan.warnings.join(), /project.*bug-fix/);
  assert.match(plan.warnings.join(), /patch.*reflect tooling/);
  assert.doesNotMatch(plan.warnings.join(), /how explorer/);
  assert.equal(plan.roles["bug-fix"], null);
  assert.deepEqual(plan.resultingRoles, { hillclimb: "inherit-parent", "swarm workers": "inherit-parent" });
  assert.deepEqual([user, project].map((p) => readFileSync(p)), original);
  const saved = run("apply", ...args);
  assert.deepEqual(saved.warnings, plan.warnings);
  assert.deepEqual(saved.roles, plan.resultingRoles);
  const after = readFileSync(project);
  assert.deepEqual(JSON.parse(after), { version: 1, defaultsVersion: 2, session_hook: false, roles: plan.resultingRoles });
  assert.deepEqual(run("preview", ...args).removedRoles, []);
  run("apply", ...args);
  assert.deepEqual(readFileSync(project), after);
  assert.deepEqual(readFileSync(user), original[0]);
  const portable = run("preview", "--preset", "portable");
  assert.equal(portable.scope, "user");
  assert.deepEqual(portable.removedRoles, ["how explorer"]);
  assert.deepEqual(portable.resultingRoles, portable.roles);
});

test("only trusted user settings can register custom panel seats", (t) => {
  const { root, file, run, apply, resolve, preset } = fixture(t);
  const providers = { fast: { kind: "cli", binary: "tool", model: "org/one", family: "other", defaultPanels: ["arena runners"] } };
  const patch = file("custom", { version: 1, providers, roles: {} });
  assert.throws(() => run("apply", "--scope", "project", "--file", patch), /providers/);
  for (const invalid of [null, false, [], ""]) {
    const bad = file("bad", { version: 1, providers: invalid, roles: {} });
    assert.throws(() => run("apply", "--scope", "user", "--file", bad), /providers object/);
  }
  run("apply", "--scope", "user", "--file", patch);
  assert.equal(run("preview", ...preset).roles["arena runners"].at(-1), "fast");
  apply("project", { "arena runners": ["fast"] });
  assert.deepEqual(resolve("arena runners").seats, [{ provider: "fast", family: "other" }]);
  for (const metadata of [{ providers }, { version: 2 }, { defaultsVersion: 0 }, { session_hook: "no" }, { unknown: 1 }]) {
    file("project/.lyrastack/config.json", { version: 1, roles: {}, ...metadata });
    assert.throws(() => run("show"));
  }
  assert.ok(existsSync(path.join(root, ".lyrastack/config.json")));
});

test("offline preview and resolution keep requests visible while writes require evidence", (t) => {
  const { run, apply, resolve, preset, file, models } = fixture(t, false);
  assert.equal(Object.keys(run("preview", "--preset", "portable").roles).length, 10);
  const preview = run("preview", ...preset);
  assert.equal(Object.keys(preview.roles).length, 10);
  assert.match(preview.warnings.join(), /catalog not supplied.*unverified/);
  assert.throws(() => run("preview", ...preset, "--strict-catalog"), /unverified/);
  assert.throws(() => run("preview", ...preset, "--models", file("empty", [])), /unverified/);
  assert.throws(() => run("apply", "--scope", "user", ...preset), /unverified/);
  assert.throws(() => apply("user", { "bug-fix": preview.roles["bug-fix"] }), /unverified/);
  apply("user", { "arena runners": ["agy-neon"], "swarm workers": "inherit-parent", hillclimb: null });
  run("apply", "--scope", "user", ...preset, "--models", models);
  for (const args of [[], ["--models", file("empty", [])]]) {
    const result = resolve("bug-fix", ...args);
    assert.deepEqual(result.seats, [{ provider: "codex", model: "a", reasoning_effort: "high", family: null, verified: false }]);
    assert.match(result.warnings.join(), /catalog unavailable.*not verified/);
    const strict = resolve("bug-fix", ...args, "--strict-catalog");
    assert.deepEqual(strict.seats, []);
    assert.match(strict.warnings.join(), /unverified/);
  }
  assert.equal(resolve("bug-fix", "--models", models).seats[0].verified, true);
  const short = file("short", [{ slug: "a", reasoning_efforts: ["medium"] }]);
  assert.deepEqual(resolve("bug-fix", "--models", short).seats, []);
});

test("small fast tier uses low only with catalog evidence", (t) => {
  const { run, preset, file } = fixture(t);
  const fast = () => run("preview", ...preset, "--budget", "small").roles["swarm workers"];
  assert.equal(fast().reasoning_effort, "medium");
  file("models.json", ["a", "b"].map((slug) => ({ slug, reasoning_efforts: ["low", "medium"] })));
  assert.equal(fast().reasoning_effort, "low");
});

test("expired and dead-owner locks are reclaimed, live locks and traversal are rejected", (t) => {
  const { apply, root, run } = fixture(t);
  apply("user", {});
  const lock = path.join(root, ".lyrastack/config.json.lock");
  writeFileSync(lock, "old");
  utimesSync(lock, 0, 0);
  apply("user", { "bug-fix": "inherit-parent" });
  assert.ok(!existsSync(lock));
  const dead = spawnSync(process.execPath, ["-e", ""]);
  writeFileSync(lock, JSON.stringify({ pid: dead.pid }));
  apply("user", { "bug-fix": null });
  assert.ok(!existsSync(lock));
  writeFileSync(lock, JSON.stringify({ pid: process.pid }));
  assert.throws(() => apply("user", {}), /EEXIST/);
  assert.throws(() => run("apply", "--scope", "project", "--project-root", root + "/../repo", "--preset", "portable"), /traversal/);
});

test("only the user settings directory can be a link", (t) => {
  const { apply, root } = fixture(t);
  const target = path.join(root, "settings");
  mkdirSync(target);
  mkdirSync(path.join(root, "project"));
  for (const dir of [".lyrastack", "project/.lyrastack"]) symlinkSync(target, path.join(root, dir), "junction");
  apply("user", { "bug-fix": "inherit-parent", "interrogate reviewers": ["kimi-code"] });
  assert.ok(existsSync(path.join(target, "config.json")));
  assert.deepEqual(userReviewers(root), ["kimi-code"]);
  assert.throws(() => apply("project", {}), /redirected/);
});

for (const redirected of ["directory", "file"]) {
  test("project reads reject a redirected settings " + redirected, (t) => {
    const { run, resolve, root, file } = fixture(t);
    const project = path.join(root, "project");
    const settings = path.join(project, ".lyrastack");
    mkdirSync(project);
    mkdirSync(path.join(root, "outside"));
    const target = file("outside/config.json", { version: 1, roles: { "arena runners": ["kimi-code"] } });
    if (redirected === "directory") symlinkSync(path.dirname(target), settings, "junction");
    else {
      mkdirSync(settings);
      try {
        symlinkSync(target, path.join(settings, "config.json"));
      } catch (error) {
        if (process.platform === "win32" && error.code === "EPERM") return t.skip("file symlinks require Windows privileges");
        throw error;
      }
    }
    assert.throws(() => run("show"), /redirected/);
    assert.throws(() => resolve("arena runners"), /redirected/);
    assert.throws(() => run("preview", "--scope", "project", "--preset", "portable"), /redirected/);
    assert.throws(() => workflowSeats("arena runners", project, root), /redirected/);
    assert.deepEqual(workflowSeats("arena runners", undefined, root).seats, []);
  });
}

test("settings and lock symlinks cannot redirect writes", (t) => {
  const { apply, root, file } = fixture(t);
  const target = file("target", { version: 1, roles: {} });
  mkdirSync(path.join(root, ".lyrastack"));
  for (const suffix of [".lock", ""]) {
    const link = path.join(root, ".lyrastack/config.json" + suffix);
    try {
      symlinkSync(target, link);
    } catch (error) {
      if (process.platform === "win32" && error.code === "EPERM") return t.skip("file symlinks require Windows privileges");
      throw error;
    }
    assert.throws(() => apply("user", {}), /redirected/);
    rmSync(link);
  }
});

test("host models CLI pages through a local app-server and never infers families", (t) => {
  const { root } = fixture(t);
  const first = { model: "gpt-example", family: "guess", supportedReasoningEfforts: [{ reasoningEffort: "high" }, "high"] };
  const second = { slug: "b", reasoning_efforts: ["low", "low", null] };
  const expected = [
    { slug: "gpt-example", reasoning_efforts: ["high"], family: null },
    { slug: "b", reasoning_efforts: ["low"], family: null },
  ];
  assert.deepEqual(normalizeModels([first, second]), expected);
  const script = path.join(root, "host.mjs");
  writeFileSync(script, [
    "#!/usr/bin/env node",
    'import { createInterface } from "node:readline";',
    'for await (const line of createInterface({ input: process.stdin })) {',
    '  const { id, method, params } = JSON.parse(line);',
    '  if (!id) continue;',
    '  const result = method === "initialize" ? {} : params.cursor === "page2"',
    '    ? { data: [' + JSON.stringify(second) + '] }',
    '    : { data: [' + JSON.stringify(first) + '], nextCursor: "page2" };',
    '  console.log(JSON.stringify({ id, result }));',
    '}',
  ].join("\n"));
  chmodSync(script, 0o755);
  const bin = process.platform === "win32" ? path.join(root, "codex.cmd") : script;
  if (bin !== script) writeFileSync(bin, 'node "%dp0%\\host.mjs" %*');
  const query = (...args) => {
    const cli = fileURLToPath(new URL("../scripts/host-query.mjs", import.meta.url));
    const result = spawnSync(process.execPath, [cli, "models", "--codex", bin, ...args], { encoding: "utf8" });
    assert.equal(result.status, 0, result.stderr);
    return JSON.parse(result.stdout);
  };
  assert.deepEqual(query("--format", "routes"), expected);
  assert.deepEqual(query(), expected);
  assert.deepEqual(query("--format", "raw"), [first, second]);
  writeFileSync(script, readFileSync(script, "utf8").replace('params.cursor === "page2"', "false"));
  assert.throws(() => query(), /repeated model\/list cursor/);
});

test("project patches reject redirected inputs before changing settings", (t) => {
  const { root, run, file } = fixture(t);
  const target = file("outside", { version: 1, roles: { "bug-fix": "inherit-parent" } });
  const link = path.join(root, "link");
  try {
    symlinkSync(target, link);
  } catch (error) {
    if (process.platform === "win32" && error.code === "EPERM") return t.skip("file symlinks require Windows privileges");
    throw error;
  }
  assert.throws(() => run("apply", "--scope", "project", "--file", link), /redirected/);
  assert.equal(existsSync(path.join(root, "project/.lyrastack/config.json")), false);
});

test("unlimited budgets use each model's supported ceiling and explicit family evidence", (t) => {
  const { run, file, preset, resolve } = fixture(t);
  file("models.json", [
    { slug: "a", reasoning_efforts: ["persistent", "low", "medium", "high", "xhigh", "max", "ultra"] },
    { slug: "b", reasoning_efforts: ["medium", "high", "xhigh", "ultra"] },
  ]);
  const { roles } = run("apply", "--scope", "user", ...preset, "--budget", "unlimited");
  assert.equal(roles.hillclimb.reasoning_effort, "persistent");
  assert.equal(roles["bug-fix"].reasoning_effort, "ultra");
  const families = file("families", { a: "first", b: "second" });
  const judge = "arena cross-judge pool";
  run("apply", "--scope", "user", "--file", file("native", { version: 1, roles: {
    [judge]: [roles.hillclimb, roles["swarm workers"]],
  } }));
  assert.deepEqual(resolve(judge, "--family", "first").seats, []);
  assert.equal(resolve(judge, "--family", "first", "--families", families).seats[0].model, "b");
});

test("service tiers require user scope and current catalog support", (t) => {
  const { file, apply, resolve } = fixture(t);
  const roles = { "bug-fix": { model: "a", reasoning_effort: "high", service_tier: "priority" } };
  assert.throws(() => apply("user", roles), /unsupported/);
  const models = normalizeModels([{ model: "a", reasoning_efforts: ["high"], serviceTiers: [{ id: "priority" }] }]);
  file("models.json", models);
  assert.throws(() => apply("project", roles), /expected explicit/);
  apply("user", roles);
  assert.equal(resolve("bug-fix").seats[0].service_tier, "priority");
  file("models.json", []);
  assert.deepEqual(resolve("bug-fix").seats, []);
});
