import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import { installAgents, renderTemplate, scanAgentNames } from "../skills/setup-pstack/scripts/manage-agents.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

async function fixture(t) {
  const temporary = await fs.mkdtemp(path.join(os.tmpdir(), "pstack-agents-"));
  t.after(() => fs.rm(temporary, { recursive: true, force: true }));
  const projectRoot = path.join(temporary, "project");
  const userHome = path.join(temporary, "home");
  await fs.mkdir(projectRoot, { recursive: true });
  await fs.mkdir(userHome, { recursive: true });
  return { projectRoot, userHome };
}

test("portable prompt assets replace the legacy top-level personas", async () => {
  await assert.rejects(fs.stat(path.join(root, "agents/poteto-agent.md")), { code: "ENOENT" });
  await assert.rejects(fs.stat(path.join(root, "agents/comment-sicko.md")), { code: "ENOENT" });

  const poteto = await fs.readFile(path.join(root, "skills/poteto-mode/references/poteto-agent-prompt.md"), "utf8");
  const comments = await fs.readFile(path.join(root, "skills/no-comments/references/comment-sicko-prompt.md"), "utf8");
  assert.match(poteto, /Read the `poteto-mode` skill's `SKILL\.md` in full/);
  assert.match(comments, /Yes\.\.\. Ha ha ha\.\.\. Yes!/);
});

test("project-scoped templates render supported Codex agent TOML", async (t) => {
  const { projectRoot, userHome } = await fixture(t);
  const result = await installAgents({ pluginRoot: root, projectRoot, userHome, scope: "project" });

  assert.equal(result.status, "installed");
  assert.equal(result.files.length, 2);
  for (const file of result.files) {
    assert.match(file.path, /^\.codex\/agents\/lyrastack-/);
    const content = await fs.readFile(path.join(projectRoot, file.path), "utf8");
    assert.match(content, /^name = "lyrastack-/m);
    assert.match(content, /^description = /m);
    assert.match(content, /^developer_instructions = """/m);
    assert.doesNotMatch(content, /\{\{PROMPT\}\}/);
  }
  const delegate = await fs.readFile(path.join(projectRoot, ".codex/agents/lyrastack-poteto-agent.toml"), "utf8");
  assert.match(delegate, /^description = .*fresh.*resume only/im);
  assert.match(delegate, /developer_instructions = """[\s\S]*read .*SKILL\.md.*in full/i);
  assert.doesNotMatch(delegate, /one (?:Poteto delegate )?per parent task|continue it for fixes/i);
  const commentProfile = await fs.readFile(
    path.join(projectRoot, ".codex/agents/lyrastack-comment-sicko.toml"),
    "utf8",
  );
  assert.match(commentProfile, /^sandbox_mode = "read-only"$/m);
  assert.match(commentProfile, /^features\.apps = false$/m);
  assert.match(commentProfile, /^features\.plugins = false$/m);
  assert.match(commentProfile, /Do not use connectors or external network tools/);
});

test("duplicate TOML names are detected across project and user layers regardless of filename", async (t) => {
  const { projectRoot, userHome } = await fixture(t);
  await fs.mkdir(path.join(projectRoot, ".codex/agents"), { recursive: true });
  await fs.mkdir(path.join(userHome, ".codex/agents"), { recursive: true });
  await fs.writeFile(path.join(projectRoot, ".codex/agents/first.toml"), "name = 'same-name'\n");
  await fs.writeFile(path.join(userHome, ".codex/agents/completely-different.toml"), 'name = "same-name"\n');

  const inventory = await scanAgentNames({ projectRoot, userHome });
  assert.equal(inventory.duplicates.length, 1);
  assert.equal(inventory.duplicates[0].name, "same-name");
  await assert.rejects(
    installAgents({ pluginRoot: root, projectRoot, userHome, scope: "project" }),
    /duplicate custom-agent name "same-name"/,
  );
});

test("an existing differently named file with a pstack agent name is never overwritten", async (t) => {
  const { projectRoot, userHome } = await fixture(t);
  await fs.mkdir(path.join(userHome, ".codex/agents"), { recursive: true });
  const unrelated = path.join(userHome, ".codex/agents/my-local-agent.toml");
  await fs.writeFile(unrelated, 'name = "lyrastack-poteto-agent"\ndeveloper_instructions = "mine"\n');

  await assert.rejects(
    installAgents({ pluginRoot: root, projectRoot, userHome, scope: "project" }),
    /custom-agent name "lyrastack-poteto-agent" is already owned by/,
  );
  assert.match(await fs.readFile(unrelated, "utf8"), /mine/);
});

test("a model pair is rendered only after the observable list validates it", async (t) => {
  const { projectRoot, userHome } = await fixture(t);
  const requested = { model: "gpt-5.6-sol", reasoning_effort: "high" };
  const result = await installAgents({
    pluginRoot: root,
    projectRoot,
    userHome,
    scope: "project",
    profile: { "lyrastack-poteto-agent": requested },
    observableModels: [{ slug: "gpt-5.6-sol", reasoning_efforts: ["high"] }],
  });
  const content = await fs.readFile(
    path.join(projectRoot, ".codex/agents/lyrastack-poteto-agent.toml"),
    "utf8",
  );
  assert.match(content, /^model = "gpt-5\.6-sol"$/m);
  assert.match(content, /^model_reasoning_effort = "high"$/m);
  const policy = result.files.find((file) => file.path.endsWith("lyrastack-poteto-agent.toml")).model_policy;
  assert.equal(policy.status, "verified-explicit");
  assert.deepEqual(policy.resolved, requested);
});

test("template substitutions preserve replacement tokens literally", () => {
  const prompt = "$& $$ $' $\x60";
  assert.equal(renderTemplate("{{MODEL_CONFIG}}\n{{PROMPT}}", prompt, { toml: { model: "$&" } }), 'model = "$&"\n' + prompt);
});

test("agent names must be top-level and outside TOML strings", async (t) => {
  const options = await fixture(t);
  const dir = path.join(options.projectRoot, ".codex/agents");
  await fs.mkdir(dir, { recursive: true });
  const examples = [
    '[section]\nname = "nested"',
    "[[agents]]\nname = 'item'",
    'instructions = """\n\\"""\nname = "fake"\n"""\nname = "real"',
    "instructions = '''\nname = 'fake'\n'''\nname = 'literal'",
    'other = "value" # """\nname = "after-comment"',
  ];
  for (const [index, content] of examples.entries()) await fs.writeFile(path.join(dir, index + ".toml"), content);
  assert.deepEqual((await scanAgentNames(options)).records.map((r) => r.name), ["real", "literal", "after-comment"]);
});

test("the agent CLI rejects unknown options before installing", async (t) => {
  const { projectRoot, userHome } = await fixture(t);
  const result = spawnSync(process.execPath, [
    path.join(root, "skills/setup-pstack/scripts/manage-agents.mjs"),
    "install", "--project-root", projectRoot, "--user-home", userHome, "--model", "unused",
  ], { encoding: "utf8" });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /--model/);
  assert.deepEqual(await fs.readdir(projectRoot), []);
});

test("agent names decode TOML long Unicode escapes exactly once", async (t) => {
  const { projectRoot, userHome } = await fixture(t);
  const directory = path.join(projectRoot, ".codex", "agents");
  await fs.mkdir(directory, { recursive: true });
  await fs.writeFile(path.join(directory, "user.toml"), String.raw`name = "\U00000041\U0001F680\\U00000041"`);
  const { records } = await scanAgentNames({ projectRoot, userHome });
  assert.equal(records[0].name, "A\u{1F680}\\U00000041");
});
