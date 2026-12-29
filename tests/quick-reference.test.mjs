import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { test } from "node:test";
import { builtins } from "../scripts/provider-registry.mjs";

const root = new URL("../", import.meta.url);
const read = (name) => readFileSync(new URL(name, root), "utf8");
const page = read("docs/quick-reference/index.html");
const catalog = JSON.parse(page.match(/<script type="application\/json" id="catalog">([\s\S]*?)<\/script>/)[1]);
const ids = (items) => items.map(({ id }) => id);
const skills = new Set(ids(catalog.skills));
const playbooks = new Set(ids(catalog.playbooks));

test("both languages link to the hosted guide and its standalone HTML", () => {
  const online = "https://minervaowl7.github.io/lyrastack/";
  for (const name of ["README.md", "README_EN.md"]) {
    const home = read(name);
    const guide = read("docs/quick-reference/" + name);
    assert.ok(home.split("\n## ")[0].includes(`href="${online}"`), name);
    assert.ok(home.includes("](./docs/quick-reference/index.html)"), name);
    assert.ok(guide.includes(`](${online})`), name);
    assert.ok(guide.includes("](./index.html)"), name);
  }
});

test("the offline reference and both Markdown indexes cover the installed inventory", () => {
  const manifest = JSON.parse(read(".codex-plugin/plugin.json"));
  const { source } = JSON.parse(read("upstream.lock.json"));
  assert.equal(catalog.meta.version, manifest.version);
  assert.equal(catalog.meta.upstreamVersion, source.version);
  assert.equal(catalog.meta.upstreamCommit, source.commit);

  const files = readdirSync(new URL("skills/", root), { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name);
  const flows = readdirSync(new URL("skills/poteto-mode/playbooks/", root)).filter((name) => name.endsWith(".md"));
  assert.deepEqual(ids(catalog.skills).sort(), files.filter((name) => !name.startsWith("principle-")).sort());
  assert.deepEqual(ids(catalog.principles).sort(), files.filter((name) => name.startsWith("principle-")).sort());
  assert.deepEqual(ids(catalog.playbooks).map((name) => name + ".md").sort(), flows.sort());
  for (const name of ["README.md", "README_EN.md"]) {
    const guide = read("docs/quick-reference/" + name);
    assert.ok(read(name).includes("./docs/quick-reference/" + name));
    for (const id of files) assert.ok(guide.includes("(../../skills/" + id + "/SKILL.md)"), id);
    for (const flow of flows) assert.ok(guide.includes("(../../skills/poteto-mode/playbooks/" + flow + ")"), flow);
  }
});

test("task starters offer a valid command, a concrete example and a way to verify the answer", () => {
  const keys = new Set();
  for (const task of catalog.tasks) {
    const [kind, id, extra] = task.key.split(":");
    assert.equal(extra, undefined, task.key);
    assert.ok(!keys.has(task.key), task.key);
    keys.add(task.key);
    assert.ok(kind === "playbook" ? playbooks.has(id) : kind === "skill" && skills.has(id), task.key);
    assert.ok(skills.has(task.related), task.related);
    assert.equal(task.template.length, 2, task.key);
    for (const field of [task.label, task.title, task.field, task.sample, ...task.template, task.verify, task.follow]) {
      assert.ok(field.trim(), task.key);
    }
    if (task.safe === "会修改代码" || task.safe === "只改文档") assert.ok(task.fallback?.trim(), task.key);
    assert.ok(task.readings.length > 0, task.key);
    for (const reading of task.readings) {
      assert.ok(reading.title.trim(), task.key);
      assert.equal(new URL(reading.url).protocol, "https:");
    }
  }
  for (const name of ["README.md", "README_EN.md"]) {
    const brief = name === "README.md" ? keys.size + " 个常用任务" : keys.size + " tasks";
    const guide = name === "README.md" ? keys.size + " 个任务模板" : keys.size + " task templates";
    assert.ok(read(name).includes(brief), name);
    assert.ok(read("docs/quick-reference/" + name).includes(guide), name);
  }
});

test("quick reference prompts, edges and steps resolve within LyraStack", () => {
  const stages = new Set(ids(catalog.stages));
  const pipelines = new Set(ids(catalog.pipelines));
  assert.deepEqual(new Set(Object.keys(catalog.skillPrompts)), skills);
  for (const skill of catalog.skills) {
    assert.ok(stages.has(skill.stage), skill.id);
    assert.ok(catalog.skillPrompts[skill.id].startsWith("{cmd} "), skill.id);
  }
  for (const [a, b] of catalog.edges) {
    assert.notEqual(a, b);
    assert.ok(skills.has(a) && skills.has(b), a + " / " + b);
  }
  for (const scene of catalog.scenarios) {
    if (scene.pipelineId) assert.ok(pipelines.has(scene.pipelineId), scene.id);
    for (const id of scene.skillIds) assert.ok(skills.has(id), id);
    for (const id of scene.playbookIds) assert.ok(playbooks.has(id), id);
  }
  const steps = catalog.pipelines.flatMap((entry) => entry.steps);
  for (const item of steps.concat(catalog.comparisons.flatMap((entry) => entry.items))) {
    if (item.kind === "playbook") assert.ok(playbooks.has(item.playbookId), item.playbookId);
    else assert.ok(skills.has(item.skillId), item.skillId);
  }
  for (const item of catalog.rescues) {
    if (item.relatedSkillId) assert.ok(skills.has(item.relatedSkillId), item.id);
    if (item.relatedPlaybookId) assert.ok(playbooks.has(item.relatedPlaybookId), item.id);
  }
  const tokens = new Set(["cmd", "modelsPath", "installCmd", ...skills]);
  for (const [, token] of JSON.stringify(catalog).matchAll(/\{([a-zA-Z0-9:-]+)\}/g)) {
    if (token.startsWith("pb:")) assert.ok(playbooks.has(token.slice(3)), token);
    else assert.ok(tokens.has(token), token);
  }
});

test("quick reference command forms and panel filters match the plugin", () => {
  assert.deepEqual(catalog.runtimeProfiles.map((profile) => profile.cmdPrefix), ["$", "$lyrastack:"]);
  assert.deepEqual(catalog.providers.flatMap((route) => route.ids).sort(), ["codex", ...Object.keys(builtins)].sort());
  assert.doesNotMatch(page, /<(?:script|iframe|img|link)\b[^>]*\b(?:src|href)=["']https?:|@import\s|url\(["']?https?:/i);
});
