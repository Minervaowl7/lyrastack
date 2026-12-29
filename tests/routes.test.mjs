import assert from "node:assert/strict";
import { test } from "node:test";
import { mkdtempSync, readFileSync, rmSync, writeFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

function fixture(t) {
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
        "--models",
        models,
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

test("preview, save and override one of seventeen roles without replacing siblings", (t) => {
  const { run, apply, resolve, preset, root } = fixture(t);
  const plan = run("preview", ...preset);
  assert.equal(Object.keys(plan.roles).length, 17);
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
  assert.equal(resolve("how explorer").seats[0].model, "b");
  apply("project", { "bug-fix": null });
  assert.equal(resolve("bug-fix").seats[0].model, "a");
});

test("judge is one verified outside-family seat in preference order", (t) => {
  const { run, resolve, preset, file } = fixture(t);
  run("apply", "--scope", "user", ...preset);
  const judge = (...args) => resolve("arena cross-judge pool", ...args).seats;
  assert.deepEqual(judge(), []);
  assert.deepEqual(
    judge("--family", "a", "--families", file("families", { "agy-neon": "a", "agy-helium": "b" }))
      .map((s) => s.provider),
    ["agy-helium"],
  );
  assert.deepEqual(
    judge("--family", "a").map((s) => s.model),
    ["b"],
  );
  assert.deepEqual(
    judge("--family", "a", "--families", file("families", { "kimi-code": "other" })).map((s) => s.provider),
    ["kimi-code"],
  );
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
  assert.deepEqual(resolve("bug-fix").seats, []);
});

test("portable preset needs no models and never selects inherited judges", (t) => {
  const { run, resolve } = fixture(t);
  run("apply", "--scope", "user", "--preset", "portable");
  assert.equal(resolve("architect runners").seats.length, 4);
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
  assert.throws(() => run("preview", ...args, "--budget", "unlimited"), /unsupported/);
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
  const sources = ["how", "why", "reflect", "swarm", "arena", "architect", "interrogate"]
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
