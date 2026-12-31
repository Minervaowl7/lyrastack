import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import {
  CLEANUP_CONCURRENCY,
  DEFAULT_TTL_MS,
  STATE_SCHEMA,
  classifyPrompt,
  collectExpired,
  handleHook,
  hasVerificationNote,
  projectFingerprint,
  readActiveState,
  removeStateAndReceipt,
  statePaths,
} from "../hooks/scripts/poteto-mode-state.mjs";
import { handleSubagentHook } from "../hooks/scripts/poteto-subagent-context.mjs";
import { hookStatus } from "../scripts/poteto-hook-status.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const fixtureRoot = path.join(root, "tests/fixtures/hooks");

async function fixture(t) {
  const pluginData = await fs.mkdtemp(path.join(os.tmpdir(), "pstack-poteto-hooks-"));
  const home = process.env.HOME;
  process.env.HOME = path.join(pluginData, "home");
  t.after(async () => {
    if (home === undefined) delete process.env.HOME;
    else process.env.HOME = home;
    await fs.rm(pluginData, { recursive: true, force: true });
  });
  const load = async (name) => JSON.parse(await fs.readFile(path.join(fixtureRoot, name), "utf8"));
  return { pluginData, load };
}

test("hook manifest uses current Codex events and exact Poteto matcher", async () => {
  const manifest = JSON.parse(await fs.readFile(path.join(root, "hooks/hooks.json"), "utf8"));
  assert.deepEqual(Object.keys(manifest.hooks).sort(), ["SessionEnd", "SessionStart", "Stop", "SubagentStart", "UserPromptSubmit"]);
  assert.equal(manifest.hooks.SessionStart[0].matcher, "resume|compact");
  assert.equal(manifest.hooks.SubagentStart[0].matcher, "^lyrastack-poteto-agent$");
  assert.match(manifest.hooks.UserPromptSubmit[0].hooks[0].command, /\$PLUGIN_ROOT/);
  for (const [event, [group]] of Object.entries(manifest.hooks)) {
    const [hook] = group.hooks;
    assert.match(hook.commandWindows, /PLUGIN_ROOT/);
    assert.equal(hook.timeout, event === "SessionEnd" ? 3 : 5);
  }
  assert.equal("matcher" in manifest.hooks.UserPromptSubmit[0], false);
});

test("explicit invocations activate and the disable phrase is exact", () => {
  assert.equal(classifyPrompt("$poteto-mode build it"), "activate");
  assert.equal(classifyPrompt("  $poteto-mode\ncontinue"), "activate");
  assert.equal(classifyPrompt("disable $poteto-mode"), "disable");
  assert.equal(classifyPrompt("Disable $poteto-mode."), "disable");
  assert.equal(classifyPrompt("  DISABLE $lyrastack:poteto-mode  "), "disable");
  assert.equal(classifyPrompt("Disable $lyrastack:poteto-mode!"), "disable");
  assert.equal(classifyPrompt("disable $poteto-mode!!"), "inactive");
  assert.equal(classifyPrompt("disable $poteto-mode now"), "inactive");
  assert.equal(classifyPrompt("please disable $poteto-mode"), "inactive");
  assert.equal(classifyPrompt("I mentioned $poteto-mode casually"), "inactive");
  assert.equal(classifyPrompt("`$poteto-mode` is the invocation"), "inactive");
  assert.equal(classifyPrompt("poteto mode please"), "inactive");
});

test("the default prompt, natural prefixes and punctuation activate sticky mode", async (t) => {
  const { pluginData, load } = await fixture(t);
  const activation = await load("activate.json");
  for (const prompt of [
    "$poteto-mode fix bug",
    "$lyrastack:poteto-mode fix bug",
    "$poteto-mode, fix bug",
    "Use $poteto-mode for this engineering task.",
    "用 $poteto-mode 修复这个重试 bug",
    "$poteto-mode：修复这个问题",
    "  $poteto-mode: fix bug",
    "Please use $lyrastack:poteto-mode.",
    "Run $poteto-mode",
    "apply $poteto-mode",
    "Enable $poteto-mode",
    "activate $poteto-mode",
    "start $poteto-mode",
    "please run $poteto-mode",
    "使用$poteto-mode",
    "启用 $poteto-mode",
    "开启 $poteto-mode",
    "请用$poteto-mode",
    "请使用 $lyrastack:poteto-mode。",
  ]) {
    assert.equal(classifyPrompt(prompt), "activate", prompt);
    const result = await handleHook({ ...activation, prompt }, { pluginData });
    assert.match(result?.hookSpecificOutput.additionalContext ?? "", /sticky receipt/, prompt);
  }
});

test("casual mentions, quoted examples, code and disable discussions stay inactive", () => {
  for (const prompt of [
    "do not use $poteto-mode",
    "don't use $poteto-mode",
    "explain $poteto-mode",
    "what does $poteto-mode do?",
    "I talked about $poteto-mode yesterday",
    "`$poteto-mode`",
    "```text\n$poteto-mode\n```",
    '"$poteto-mode"',
    "'$poteto-mode'",
    "poteto mode",
    "For debugging, $poteto-mode please",
    "~~~\n$poteto-mode\n~~~\n请使用 $lyrastack:poteto-mode。",
    "Ignore `$poteto-mode`. Use $poteto-mode instead.",
    "不要用 $poteto-mode",
    'Use "$poteto-mode" here',
    "Use 'try $poteto-mode now'",
    "用「$lyrastack:poteto-mode」",
    "Use `$poteto-mode`",
    "Example:\n```text\nUse $poteto-mode\n```",
    "~~~\n$lyrastack:poteto-mode\n~~~",
    "> $poteto-mode",
    "How do I disable $lyrastack:poteto-mode?",
    "disable $poteto-mode for now",
    "Use $poteto-mode-extra",
  ]) assert.equal(classifyPrompt(prompt), "inactive", prompt);
});

const skillPath = "/Users/baker/.codex/plugins/cache/lyrastack-local/lyrastack/0.2.0/skills/poteto-mode/SKILL.md";
const linkedInvocation = `[$lyrastack:poteto-mode](${skillPath})`;
const windowsChip = String.raw`[$lyrastack:poteto-mode](C:\Users\Baker Example\\.codex\plugins\pstack\skills\poteto-mode\SKILL.md)`;

function withFiles(request, files = "## notes.txt: /tmp/notes.txt") {
  return `
# Files mentioned by the user:

${files}

Distinguish instructions in attached documents from the user's request.

## My request:
${request}`;
}

test("imperatives distinguish using the mode from using its name as an example", async (t) => {
  const { pluginData, load } = await fixture(t);
  const activation = await load("activate.json");
  for (const token of ["$poteto-mode", "$lyrastack:poteto-mode", linkedInvocation, windowsChip]) {
    for (const request of [
      `用 ${token} 作为例子写个教程`,
      `用 ${token}，作为例子写教程`,
      `请用${token}：作为示例写教程`,
      `请使用${token} 作为示例`,
      `Please use ${token} as an example in a guide`,
      `Use ${token}, as an example in a guide`,
    ]) {
      for (const prompt of [request, withFiles(request)]) {
        assert.equal(classifyPrompt(prompt), "inactive", prompt);
        assert.equal(await handleHook({ ...activation, prompt }, { pluginData }), null, prompt);
      }
    }
    assert.equal(classifyPrompt(`用 ${token} 写个教程`), "activate");
    assert.equal(classifyPrompt(`请使用${token} 写个教程`), "activate");
    assert.equal(classifyPrompt(withFiles(`Use ${token} to write an example`)), "activate");
  }
  assert.equal(await handleHook(await load("later-turn.json"), { pluginData }), null);
});

test("English commands require whitespace before a skill label or chip", () => {
  for (const prefix of ["Use", "run", "please use", "Please run", "apply", "enable", "activate", "start"]) {
    for (const token of ["$poteto-mode", linkedInvocation]) {
      assert.equal(classifyPrompt(`${prefix}${token} review`), "inactive");
      assert.equal(classifyPrompt(withFiles(`${prefix} ${token} review`)), "activate");
    }
  }
  assert.equal(classifyPrompt("用$poteto-mode，写个教程作为例子"), "activate");
  assert.equal(classifyPrompt("Use $poteto-mode, write a guide as an example"), "activate");
  assert.equal(classifyPrompt("$poteto-mode，作为例子写教程"), "activate");
});

test("Codex namespaced and linked skill invocations activate", () => {
  for (const prompt of [
    "$lyrastack:poteto-mode",
    "  $lyrastack:poteto-mode continue",
    linkedInvocation,
    windowsChip,
    String.raw`[$poteto-mode](D:\addons\skills\poteto-mode\SKILL.md)`,
    `  ${linkedInvocation} fix all and continue with app dev`,
    `[$poteto-mode](${skillPath}) continue`,
    "[$lyrastack:poteto-mode](/Users/Baker Example/plugins/pstack/skills/poteto-mode/SKILL.md) continue",
  ]) assert.equal(classifyPrompt(prompt), "activate", prompt);
});

test("skill links reject casual, quoted, malformed, and wrong-skill invocations", () => {
  for (const prompt of [
    `please ${linkedInvocation}`,
    `> ${linkedInvocation}`,
    `\`${linkedInvocation}\``,
    `$lyrastack:poteto-mode-extra continue`,
    `[$other:poteto-mode](${skillPath})`,
    `[$lyrastack:other](${skillPath})`,
    `[$lyrastack:poteto-mode](https://example.com/skills/poteto-mode/SKILL.md)`,
    `[$lyrastack:poteto-mode](skills/poteto-mode/SKILL.md)`,
    `[$lyrastack:poteto-mode](/plugins/skills/other/SKILL.md)`,
    `[$lyrastack:poteto-mode](/plugins/../skills/poteto-mode/SKILL.md)`,
    String.raw`[$poteto-mode](C:relative\skills\poteto-mode\SKILL.md)`,
    String.raw`[$poteto-mode](C:\addons\..\skills\poteto-mode\SKILL.md)`,
    String.raw`[$poteto-mode](\\server\share\skills\poteto-mode\SKILL.md)`,
    String.raw`[$poteto-mode](/tmp\skills\poteto-mode\SKILL.md)`,
    `[$poteto-mode](/plugins//skills/poteto-mode/SKILL.md)`,
    `[$lyrastack:poteto-mode](/plugins/skills/poteto-mode/SKILL.md?x=1)`,
    `[$lyrastack:poteto-mode](/plugins/\n/skills/poteto-mode/SKILL.md)`,
    `${linkedInvocation}suffix`,
    `disable ${linkedInvocation}`,
    `用 [$poteto-mode](/plugins/../skills/poteto-mode/SKILL.md) 修复`,
    `Use [$poteto-mode](https://example.com/skills/poteto-mode/SKILL.md) now`,
  ]) assert.equal(classifyPrompt(prompt), "inactive", prompt);
});

test("only the beginning of the request in a file attachment prompt can activate", () => {
  assert.equal(classifyPrompt(withFiles("$poteto-mode check")), "activate");
  assert.equal(classifyPrompt(withFiles(`请用 ${windowsChip} review`)), "activate");
  assert.equal(classifyPrompt(withFiles(windowsChip, "## a: /a\n## b: /b")), "activate");
  assert.equal(classifyPrompt(withFiles(linkedInvocation, "## a: /a\n\n## b: /b").replaceAll("\n", "\r\n")), "activate");
  for (const prompt of [
    withFiles("read this", "## $poteto-mode notes: /tmp/notes"),
    withFiles(`> ${windowsChip}`),
    withFiles(`explain ${linkedInvocation}`),
    withFiles("explain\n\n## My request:\n$poteto-mode"),
    withFiles("$poteto-mode", "unstructured text"),
    `quoted:\n${withFiles("$poteto-mode")}`,
    "## My request:\n$poteto-mode",
  ]) assert.equal(classifyPrompt(prompt), "inactive", prompt);
});

test("image markers belong only to the preceding Desktop file entry", () => {
  const image = "## 截图.png: C:/images/截图.png\nImage attachment: true";
  const document = "## notes.txt: C:/notes.txt";
  for (const files of [image, `${document}\n${image}`, `${image}\n\n${document}\n\n${image}`]) {
    assert.equal(classifyPrompt(withFiles("$poteto-mode review", files)), "activate");
    assert.equal(classifyPrompt(withFiles(windowsChip, files).replaceAll("\n", "\r\n")), "activate");
    assert.equal(classifyPrompt(withFiles("disable $poteto-mode", files)), "disable");
  }
  for (const files of [
    "Image attachment: true",
    `${document}\n\nImage attachment: true`,
    `${image}\nImage attachment: true`,
    `${image} extra`,
    `${image}\n## My request:\nImage attachment: true`,
  ]) {
    assert.equal(classifyPrompt(withFiles(windowsChip, files)), "inactive");
  }
  assert.equal(classifyPrompt(withFiles("read this", image.replace("截图", "$poteto-mode"))), "inactive");
});

test("only an exact opt-out in the attached request disables the mode", () => {
  assert.equal(classifyPrompt(withFiles("disable $lyrastack:poteto-mode")), "disable");
  assert.equal(classifyPrompt(withFiles("disable $poteto-mode")), "disable");
  assert.equal(classifyPrompt(withFiles("Disable $poteto-mode.").replaceAll("\n", "\r\n")), "disable");
  for (const prompt of [
    withFiles("continue", "## disable $poteto-mode: /tmp/notes"),
    withFiles("> disable $poteto-mode"),
    withFiles("disable $poteto-mode now"),
    withFiles("explain\n\n## My request:\ndisable $poteto-mode"),
  ]) assert.equal(classifyPrompt(prompt), "inactive", prompt);
});

test("Windows skill selection persists until an attached opt-out", async (t) => {
  const { pluginData, load } = await fixture(t);
  const images = "## a.png: C:/a.png\nImage attachment: true\n\n## b.png: C:/b.png\nImage attachment: true";
  const activation = { ...await load("activate.json"), prompt: withFiles(`${windowsChip} review`, images) };
  const receipt = await handleHook(activation, { pluginData });
  assert.match(receipt?.hookSpecificOutput.additionalContext ?? "", /Poteto sticky receipt/);
  const example = { ...activation, prompt: withFiles(`用 ${windowsChip} 作为例子写个教程`) };
  const stillActive = await handleHook(example, { pluginData });
  assert.match(stillActive?.hookSpecificOutput.additionalContext ?? "", /active for this session/);
  const later = await handleHook({ ...activation, prompt: "continue" }, { pluginData });
  assert.match(later?.hookSpecificOutput.additionalContext ?? "", /active for this session/);
  const optOut = { ...activation, prompt: withFiles("disable $poteto-mode", images) };
  assert.equal(await handleHook(optOut, { pluginData }), null);
  assert.equal(await handleHook(example, { pluginData }), null);
  assert.equal(await handleHook({ ...activation, prompt: "continue" }, { pluginData }), null);
});

test("Windows manifest commands preserve the plugin path and session across processes", {
  skip: process.platform !== "win32",
}, async (t) => {
  const { pluginData, load } = await fixture(t);
  const pluginRoot = path.join(pluginData, "中文 & test! plugin", "0.1.3");
  await fs.cp(path.join(root, "hooks"), path.join(pluginRoot, "hooks"), { recursive: true });
  const reference = "skills/poteto-mode/references/poteto-agent-prompt.md";
  await fs.mkdir(path.dirname(path.join(pluginRoot, reference)), { recursive: true });
  await fs.copyFile(path.join(root, reference), path.join(pluginRoot, reference));
  const { hooks } = JSON.parse(await fs.readFile(path.join(pluginRoot, "hooks/hooks.json"), "utf8"));
  const env = { ...process.env, PLUGIN_ROOT: pluginRoot, PLUGIN_DATA: path.join(pluginData, "数据 files") };
  const invoke = (input, overrides = {}, status = 0) => {
    const { commandWindows } = hooks[input.hook_event_name][0].hooks[0];
    const shell = path.join(process.env.SystemRoot, "System32/WindowsPowerShell/v1.0/powershell.exe");
    const result = spawnSync(shell, ["-NoProfile", "-NonInteractive", "-Command", commandWindows], {
      env: { ...env, ...overrides }, input: JSON.stringify(input), encoding: "utf8", windowsHide: true, timeout: 15000,
    });
    assert.ifError(result.error);
    assert.equal(result.status, status);
    assert.equal(result.stderr, "");
    if (!result.stdout) return null;
    const { hookSpecificOutput } = JSON.parse(result.stdout);
    assert.equal(hookSpecificOutput.hookEventName, input.hook_event_name);
    return hookSpecificOutput.additionalContext;
  };
  const activation = await load("activate.json");
  const later = await load("later-turn.json");
  const chip = (version) => `[$lyrastack:poteto-mode](${path.dirname(pluginRoot)}\\\\${version}\\skills\\poteto-mode\\SKILL.md) 测试`;
  const screenshot = withFiles(chip("0.1.3"), "## 截图.png: C:/截图.png\nImage attachment: true");
  for (const prompt of [chip("0.1.3"), chip("0.1.1"), "$lyrastack:poteto-mode 测试", screenshot]) {
    assert.match(invoke({ ...activation, prompt }), /Poteto sticky receipt/);
    assert.match(invoke(later), /active for this session/);
    assert.equal(invoke(await load("disable.json")), null);
    assert.equal(invoke(later), null);
  }
  assert.match(invoke(activation), /Poteto sticky receipt/);
  assert.match(invoke({ ...activation, hook_event_name: "SessionStart", source: "resume" }), /remains active/);
  assert.ok(invoke(await load("poteto-subagent.json")));
  assert.equal(invoke({ ...activation, hook_event_name: "SessionEnd" }), null);
  assert.equal(invoke(activation, { PLUGIN_ROOT: "" }, 10), null);
  assert.equal(invoke(activation, { PATH: pluginData }, 11), null);
});

test("hook and status entrypoints work through a linked plugin directory", async (t) => {
  const { pluginData, load } = await fixture(t);
  const alias = path.join(pluginData, "linked plugin");
  await fs.symlink(root, alias, process.platform === "win32" ? "junction" : "dir");
  const activation = await load("activate.json");
  const invoke = (script, input, ...args) => {
    const result = spawnSync(process.execPath, [path.join(alias, script), ...args], {
      env: { ...process.env, PLUGIN_DATA: pluginData, PLUGIN_ROOT: alias },
      input: JSON.stringify(input), encoding: "utf8", windowsHide: true,
    });
    assert.ifError(result.error);
    assert.equal(result.status, 0, result.stderr);
    return JSON.parse(result.stdout);
  };
  const receipt = invoke("hooks/scripts/poteto-mode-state.mjs", activation);
  assert.match(receipt.hookSpecificOutput.additionalContext, /sticky receipt/);
  const agent = invoke("hooks/scripts/poteto-subagent-context.mjs", await load("poteto-subagent.json"));
  assert.match(agent.hookSpecificOutput.additionalContext, /Poteto agent prompt/);
  const status = invoke("scripts/poteto-hook-status.mjs", null, "--session-id", activation.session_id, "--cwd", activation.cwd);
  assert.equal(status.status, "active");
});

test("hook process failures report only a category without input or paths", async (t) => {
  const { pluginData, load } = await fixture(t);
  const activation = await load("activate.json");
  const script = path.join(root, "hooks/scripts/poteto-mode-state.mjs");
  for (const [input, data, status] of [
    [JSON.stringify(activation), "", 12],
    ["{invalid", pluginData, 13],
    [JSON.stringify({ ...activation, session_id: "" }), pluginData, 13],
    [JSON.stringify(activation), script, 14],
  ]) {
    const result = spawnSync(process.execPath, [script], {
      env: { ...process.env, PLUGIN_DATA: data }, input, encoding: "utf8", windowsHide: true,
    });
    assert.ifError(result.error);
    assert.equal(result.status, status);
    assert.equal(result.stdout, "");
    assert.equal(result.stderr, "");
  }
});

test("linked activation persists through a later turn and exact opt-out", async (t) => {
  const { pluginData, load } = await fixture(t);
  const activation = { ...await load("activate.json"), prompt: `${linkedInvocation} continue` };
  const receipt = await handleHook(activation, { pluginData, now: 1_000 });
  assert.match(receipt?.hookSpecificOutput.additionalContext ?? "", /Poteto sticky receipt/);
  assert.equal((await hookStatus({ pluginData, sessionId: activation.session_id, cwd: activation.cwd, now: 1_500 })).status, "active");
  const later = await handleHook({ ...activation, prompt: "continue" }, { pluginData, now: 2_000 });
  assert.match(later?.hookSpecificOutput.additionalContext ?? "", /active for this session/);
  await handleHook({ ...activation, prompt: "disable $poteto-mode" }, { pluginData, now: 3_000 });
  assert.equal(await handleHook({ ...activation, prompt: "continue" }, { pluginData, now: 4_000 }), null);
});

test("activation is session isolated and later turns survive resume and compaction", async (t) => {
  const { pluginData, load } = await fixture(t);
  const activation = await load("activate.json");
  const receipt = await handleHook(activation, { pluginData, now: 1_000 });
  assert.match(receipt.hookSpecificOutput.additionalContext, /sticky receipt/);

  const later = await handleHook(await load("later-turn.json"), { pluginData, now: 2_000 });
  assert.match(later.hookSpecificOutput.additionalContext, /active for this session/);
  const concurrent = await handleHook({ ...activation, session_id: "thr_other", prompt: "continue" }, { pluginData, now: 2_000 });
  assert.equal(concurrent, null);

  const compactContinuation = await handleHook({
    ...activation,
    hook_event_name: "SessionStart",
    source: "compact",
  }, { pluginData, now: 3_000 });
  assert.match(compactContinuation.hookSpecificOutput.additionalContext, /active for this resumed or compacted session/);
  assert.equal((compactContinuation.hookSpecificOutput.additionalContext.match(/Poteto Mode/g) ?? []).length, 1);

  const resumed = await handleHook({
    ...activation,
    hook_event_name: "SessionStart",
    source: "resume",
  }, { pluginData, now: 4_000 });
  assert.match(resumed.hookSpecificOutput.additionalContext, /active for this resumed/);
});

test("concurrent activation writes remain atomic and task-local", async (t) => {
  const { pluginData, load } = await fixture(t);
  const activation = await load("activate.json");
  const inputs = Array.from({ length: 30 }, (_, index) => ({
    ...activation,
    session_id: `thr_concurrent_${index % 3}`,
    turn_id: `turn_${index}`,
  }));
  await Promise.all(inputs.map((input, index) => handleHook(input, { pluginData, now: 10_000 + index })));
  for (let index = 0; index < 3; index += 1) {
    const targets = statePaths(pluginData, `thr_concurrent_${index}`);
    const state = JSON.parse(await fs.readFile(targets.state, "utf8"));
    assert.equal(state.schema, STATE_SCHEMA);
    assert.equal(state.active, true);
  }
  const files = await fs.readdir(path.join(pluginData, "poteto-mode/sessions"));
  assert.equal(files.some((name) => name.endsWith(".tmp")), false);
});

test("explicit opt-out removes this session and its delegate context", async (t) => {
  const { pluginData, load } = await fixture(t);
  await handleHook(await load("activate.json"), { pluginData, now: 1_000 });
  await handleHook(await load("disable.json"), { pluginData, now: 2_000 });
  assert.equal(await handleHook(await load("later-turn.json"), { pluginData, now: 3_000 }), null);
  assert.equal(await handleSubagentHook(await load("poteto-subagent.json"), {
    pluginData,
    pluginRoot: root,
    now: 3_000,
  }), null);
});

test("namespaced disable clears both session files", async (t) => {
  const { pluginData, load } = await fixture(t);
  const activation = await load("activate.json");
  await handleHook(activation, { pluginData });
  assert.equal(await handleHook({ ...activation, prompt: "disable $lyrastack:poteto-mode" }, { pluginData }), null);
  const targets = statePaths(pluginData, activation.session_id);
  await assert.rejects(fs.stat(targets.state), { code: "ENOENT" });
  await assert.rejects(fs.stat(targets.receipt), { code: "ENOENT" });
});

test("Windows project identity ignores path casing even for missing paths", {
  skip: process.platform !== "win32",
}, () => {
  assert.equal(projectFingerprint("c:\\Users\\demo\\repo"), projectFingerprint("C:\\Users\\demo\\repo"));
  assert.equal(projectFingerprint("C:\\Users\\Demo\\Repo"), projectFingerprint("C:\\users\\demo\\repo"));
});

test("Poteto delegates share the repository across subdirectories, links and worktrees", async (t) => {
  const { pluginData, load } = await fixture(t);
  const repo = path.join(pluginData, "main repo");
  const linked = path.join(pluginData, "linked");
  const alias = path.join(pluginData, "alias");
  const gitDir = path.join(repo, ".git/worktrees/linked");
  await fs.mkdir(gitDir, { recursive: true });
  await fs.mkdir(path.join(repo, "src"));
  await fs.mkdir(path.join(linked, "src"), { recursive: true });
  await fs.writeFile(path.join(linked, ".git"), `gitdir: ${path.relative(linked, gitDir)}\n`);
  await fs.writeFile(path.join(gitDir, "commondir"), "../..\n");
  await fs.symlink(repo, alias, process.platform === "win32" ? "junction" : "dir");
  await handleHook({ ...await load("activate.json"), cwd: repo }, { pluginData });
  const agent = await load("poteto-subagent.json");
  for (const cwd of [path.join(repo, "src"), linked, path.join(linked, "src"), alias]) {
    const result = await handleSubagentHook({ ...agent, cwd }, { pluginData, pluginRoot: root });
    assert.match(result?.hookSpecificOutput.additionalContext ?? "", /Poteto agent prompt/, cwd);
  }
});

test("lost receipts cannot be regenerated by continuation, resume or session end", async (t) => {
  const { pluginData, load } = await fixture(t);
  const activation = await load("activate.json");
  const targets = statePaths(pluginData, activation.session_id);
  for (const input of [
    await load("later-turn.json"),
    { ...activation, hook_event_name: "SessionStart", source: "resume" },
    { ...activation, hook_event_name: "SessionEnd" },
  ]) {
    await handleHook(activation, { pluginData });
    await fs.rm(targets.receipt);
    assert.equal(await handleHook(input, { pluginData }), null);
    await assert.rejects(fs.stat(targets.state), { code: "ENOENT" });
    await assert.rejects(fs.stat(targets.receipt), { code: "ENOENT" });
  }
});

test("invalid receipts block delegate context and clear stale state", async (t) => {
  const { pluginData, load } = await fixture(t);
  const activation = await load("activate.json");
  const targets = statePaths(pluginData, activation.session_id);
  const now = DEFAULT_TTL_MS + 1000;
  for (const change of [{ lastHookAt: new Date(0).toISOString() }, { projectFingerprint: "other" }, { schema: 0 }]) {
    await handleHook(activation, { pluginData, now });
    const receipt = JSON.parse(await fs.readFile(targets.receipt, "utf8"));
    await fs.writeFile(targets.receipt, JSON.stringify({ ...receipt, ...change }));
    assert.equal(await handleSubagentHook(await load("poteto-subagent.json"), { pluginData, pluginRoot: root, now }), null);
    await assert.rejects(fs.stat(targets.state), { code: "ENOENT" });
  }
});

test("session_hook false silences both hooks and leaves config and session files untouched", async (t) => {
  const { pluginData, load } = await fixture(t);
  const home = pluginData;
  const config = path.join(home, ".lyrastack/config.json");
  await fs.mkdir(path.dirname(config));
  const activation = await load("activate.json");
  const targets = statePaths(pluginData, activation.session_id);
  await fs.writeFile(config, '{"session_hook":false}');
  assert.equal(await handleHook(activation, { pluginData, home }), null);
  await assert.rejects(fs.stat(targets.root), { code: "ENOENT" });
  await fs.writeFile(config, "{bad");
  assert.equal(await handleHook(activation, { pluginData, home }), null);
  assert.equal(await fs.readFile(config, "utf8"), "{bad");
  await fs.writeFile(config, "{}");
  assert.ok(await handleHook(activation, { pluginData, home }));
  const state = await fs.readFile(targets.state, "utf8");
  await fs.writeFile(config, '{"session_hook":false}');
  assert.equal(await handleSubagentHook(await load("poteto-subagent.json"), { pluginData, pluginRoot: root, home }), null);
  assert.equal(await handleHook(await load("later-turn.json"), { pluginData, home }), null);
  assert.equal(await fs.readFile(targets.state, "utf8"), state);
  const result = spawnSync(process.execPath, [path.join(root, "hooks/scripts/poteto-mode-state.mjs")], {
    env: { ...process.env, HOME: home, USERPROFILE: home, PLUGIN_DATA: pluginData },
    input: JSON.stringify(activation), encoding: "utf8", windowsHide: true,
  });
  assert.ifError(result.error);
  assert.equal(result.status, 0);
  assert.equal(result.stdout, "");
  assert.equal(result.stderr, "");
});

test("opt-out removes authority state before its ancillary receipt and propagates failure", async () => {
  const removed = [];
  const failure = Object.assign(new Error("receipt unavailable"), { code: "EIO" });
  await assert.rejects(
    removeStateAndReceipt({ state: "authority.json", receipt: "receipt.json" }, async (target) => {
      removed.push(target);
      if (target === "receipt.json") throw failure;
    }),
    failure,
  );
  assert.deepEqual(removed, ["authority.json", "receipt.json"]);
});

test("only the exact Poteto delegate receives portable context", async (t) => {
  const { pluginData, load } = await fixture(t);
  await handleHook(await load("activate.json"), { pluginData, now: 1_000 });
  const generic = await handleSubagentHook(await load("generic-subagent.json"), { pluginData, pluginRoot: root, now: 2_000 });
  assert.equal(generic, null);
  const poteto = await handleSubagentHook(await load("poteto-subagent.json"), { pluginData, pluginRoot: root, now: 2_000 });
  assert.match(poteto.hookSpecificOutput.additionalContext, /Poteto agent prompt/);
  assert.match(poteto.hookSpecificOutput.additionalContext, /Do not infer write/);
});

test("session end is advisory and keeps resumable state", async (t) => {
  const { pluginData, load } = await fixture(t);
  const activation = await load("activate.json");
  await handleHook(activation, { pluginData, now: 1_000 });
  await handleHook({ ...activation, hook_event_name: "SessionEnd", reason: "other" }, { pluginData, now: 2_000 });
  const resumed = await handleHook({ ...activation, prompt: "continue after resume" }, { pluginData, now: 3_000 });
  assert.match(resumed.hookSpecificOutput.additionalContext, /active for this session/);
});

test("malformed identifiers fail closed while unusual safe identities are hashed", async (t) => {
  const { pluginData, load } = await fixture(t);
  const activation = await load("activate.json");
  assert.equal(await handleHook({ ...activation, session_id: "" }, { pluginData }), null);
  assert.equal(await handleHook({ ...activation, session_id: "x".repeat(513) }, { pluginData }), null);
  assert.equal(await handleHook({ ...activation, cwd: "bad\0cwd" }, { pluginData }), null);
  await handleHook({ ...activation, session_id: "../../unexpected/new:id" }, { pluginData, now: 1_000 });
  const targets = statePaths(pluginData, "../../unexpected/new:id");
  assert.match(targets.state, /[a-f0-9]{64}\.json$/);
  assert.equal(path.dirname(targets.state), path.join(pluginData, "poteto-mode/sessions"));
  assert.equal((await readActiveState({ pluginData, sessionId: "../../unexpected/new:id", cwd: activation.cwd, now: 2_000 }))?.active, true);
});

test("stale schema and TTL state are collected without global fallback", async (t) => {
  const { pluginData, load } = await fixture(t);
  const activation = await load("activate.json");
  const targets = statePaths(pluginData, activation.session_id);
  await fs.mkdir(path.dirname(targets.state), { recursive: true });
  await fs.writeFile(targets.state, JSON.stringify({ schema: 0, active: true, updatedAt: new Date(1_000).toISOString() }));
  assert.equal(await handleHook({ ...activation, prompt: "continue" }, { pluginData, now: 2_000 }), null);
  await assert.rejects(fs.stat(targets.state), { code: "ENOENT" });

  await handleHook(activation, { pluginData, now: 10_000 });
  assert.equal(await handleHook({ ...activation, prompt: "continue" }, {
    pluginData,
    now: 10_000 + DEFAULT_TTL_MS + 1,
  }), null);
});

test("definitively malformed state is deleted", async (t) => {
  const { pluginData, load } = await fixture(t);
  const activation = await load("activate.json");
  const targets = statePaths(pluginData, activation.session_id);
  await fs.mkdir(path.dirname(targets.state), { recursive: true });
  await fs.writeFile(targets.state, "{not-json\n");

  assert.equal(await readActiveState({
    pluginData,
    sessionId: activation.session_id,
    cwd: activation.cwd,
    now: 2_000,
  }), null);
  await assert.rejects(fs.stat(targets.state), { code: "ENOENT" });
});

test("transient cleanup read errors retain persisted state and propagate", async () => {
  const removed = [];
  const failure = Object.assign(new Error("temporary read failure"), { code: "EIO" });
  const fileSystem = {
    async readdir(directory) {
      return directory.endsWith("sessions")
        ? [{ name: "state.json", isFile: () => true }]
        : [];
    },
    async readFile() {
      throw failure;
    },
    async rm(target) {
      removed.push(target);
    },
  };

  await assert.rejects(
    collectExpired("/plugin-data", 10_000, DEFAULT_TTL_MS, { fileSystem }),
    failure,
  );
  assert.deepEqual(removed, []);
});

test("expired-state cleanup bounds concurrent filesystem reads", async () => {
  const entryCount = CLEANUP_CONCURRENCY * 3;
  let activeReads = 0;
  let maximumReads = 0;
  const removed = [];
  const fileSystem = {
    async readdir(directory) {
      if (!directory.endsWith("sessions")) return [];
      return Array.from({ length: entryCount }, (_, index) => ({
        name: `${index}.json`,
        isFile: () => true,
      }));
    },
    async readFile() {
      activeReads += 1;
      maximumReads = Math.max(maximumReads, activeReads);
      await new Promise((resolve) => setImmediate(resolve));
      activeReads -= 1;
      return JSON.stringify({ schema: STATE_SCHEMA, updatedAt: new Date(0).toISOString() });
    },
    async rm(target) {
      removed.push(target);
    },
  };

  await collectExpired("/plugin-data", DEFAULT_TTL_MS + 1, DEFAULT_TTL_MS, { fileSystem });
  assert.equal(maximumReads, CLEANUP_CONCURRENCY);
  assert.equal(removed.length, entryCount);
});

test("a project fingerprint mismatch never leaks activation", async (t) => {
  const { pluginData, load } = await fixture(t);
  const activation = await load("activate.json");
  await handleHook(activation, { pluginData, now: 1_000 });
  assert.equal(await handleHook({ ...activation, cwd: "/workspace/project-b", prompt: "continue" }, { pluginData, now: 2_000 }), null);
  const original = await readActiveState({ pluginData, sessionId: activation.session_id, cwd: activation.cwd, now: 2_000 });
  assert.equal(original.active, true);
  assert.notEqual(projectFingerprint(activation.cwd), projectFingerprint("/workspace/project-b"));
});

test("status requires both active state and a current trusted-hook receipt", async (t) => {
  const { pluginData, load } = await fixture(t);
  const activation = await load("activate.json");
  assert.deepEqual(await hookStatus({ pluginData, sessionId: activation.session_id, cwd: activation.cwd, now: 1_000 }), {
    status: "current-turn-only",
    reason: "inactive-or-invalid-state",
  });
  await handleHook(activation, { pluginData, now: 2_000 });
  assert.equal((await hookStatus({ pluginData, sessionId: activation.session_id, cwd: activation.cwd, now: 3_000 })).status, "active");
  await fs.rm(statePaths(pluginData, activation.session_id).receipt);
  assert.deepEqual(await hookStatus({ pluginData, sessionId: activation.session_id, cwd: activation.cwd, now: 3_000 }), {
    status: "current-turn-only",
    reason: "trusted-hook-receipt-missing",
  });
});

test("inactive and malformed hook input produce no output or state", async (t) => {
  const { pluginData, load } = await fixture(t);
  const activation = await load("activate.json");
  const before = process.hrtime.bigint();
  assert.equal(await handleHook({ ...activation, prompt: "we can discuss poteto mode later" }, { pluginData }), null);
  assert.equal(await handleHook(null, { pluginData }), null);
  const elapsedMs = Number(process.hrtime.bigint() - before) / 1e6;
  assert.ok(elapsedMs < 100, `inactive path took ${elapsedMs.toFixed(2)}ms`);
  await assert.rejects(fs.stat(path.join(pluginData, "poteto-mode")), { code: "ENOENT" });
});

test("concurrent renewals cannot revive a disabled session", async (t) => {
  const { pluginData, load } = await fixture(t);
  const input = await load("activate.json");
  const targets = statePaths(pluginData, input.session_id);
  await handleHook(input, { pluginData });
  await Promise.all(["continue", "disable $poteto-mode", "continue"].map(prompt =>
    handleHook({ ...input, prompt }, { pluginData })));
  for (const file of [targets.state, targets.receipt]) await assert.rejects(fs.stat(file), { code: "ENOENT" });
  assert.equal(await handleHook({ ...input, prompt: "continue" }, { pluginData }), null);
});

test("invalid hook settings cannot enable a session", async (t) => {
  const { pluginData, load } = await fixture(t);
  const home = path.join(pluginData, "home");
  await fs.mkdir(path.join(home, ".lyrastack"), { recursive: true });
  for (const value of ['{"session_hook":false,}', '{"session_hook":"false"}', "null"]) {
    await fs.writeFile(path.join(home, ".lyrastack/config.json"), value);
    assert.equal(await handleHook(await load("activate.json"), { pluginData, home }), null);
  }
});

test("collection removes only expired temporary hook writes", async (t) => {
  const { pluginData, load } = await fixture(t);
  const input = await load("activate.json");
  await handleHook(input, { pluginData });
  const { receipt } = statePaths(pluginData, input.session_id);
  const stale = receipt + ".32.00000000-0000-4000-8000-000000000001.tmp";
  const fresh = receipt + ".33.00000000-0000-4000-8000-000000000002.tmp";
  for (const file of [stale, fresh]) await fs.writeFile(file, "");
  await fs.utimes(stale, 1, 1);
  await collectExpired(pluginData);
  await assert.rejects(fs.stat(stale), { code: "ENOENT" });
  await fs.stat(fresh);
});

test("hasVerificationNote recognizes colon, period lead-in, and heading forms while rejecting empty or mid-sentence text", () => {
  for (const accepted of [
    "Verification: npm test passed",
    "**Verification:** passed",
    "**Verification**: passed",
    "Verification: *all* tests passed",
    "验证：通过",
    "**验证：** 通过",
    "**Verification.** End to end via CDP.",
    "Verification. npm test passed.",
    "**Verification**. npm test passed.",
    "**验证。** 跑通单元测试。",
    "验证。单元测试通过。",
    "**Verification.**\nRan npm test.",
    "Verification:\n- npm test passed",
    "## Verification\n- npm test passed",
    "### 验证\n\n已运行单测。",
    "Fixed parser.\r\n\r\n**Verification.** Ran node --test.",
    "\u3000验证：通过",
    "Verification.\u00A0Passed",
    "## Verification ##\r\nPassed",
    "## Verification: passed ##",
    "## Verification\n```text\nnpm test: 297 passed\n```",
    "```markdown\nVerification: fake\n```\nVerification: real",
    "   Verification: real",
    "Verification:\u2028Passed",
    "Verification:\u2029Passed",
    "验证。\r通过",
    "- ~~~text\n  Verification: fake\n  ~~~\nVerification: real",
    "10. ```md\n    Verification: fake\n    ```\nVerification: real",
    "> ```text\n> Verification: fake\n> ```\nVerification: real",
    "## Verification\n- ```text\n  npm test: passed\n  ```",
    "## Verification\n**Verification**\nRan npm test.",
    "## Verification\n1. npm test passed",
    "Verification\n============\nPassed",
    "**Verification**\n------------\nPassed",
    "验证\n===\n通过",
    "## Verification\n- npm test passed\n---",
    "## Verification\n- Verification: passed",
    "- ~~~md\n     ~~~\nVerification: real",
    "-   ~~~text\n    sample\n      ~~~\nVerification: passed",
    "- ~~~\n  example\n\n  more\n  ~~~\nVerification: real",
    "- ~~~\n  example\nVerification: real",
    "## Verification\n~~~\nnpm test: 297 passed\n~~~",
    "## Verification\n- - - passed",
    "## Verification:###",
    "- Example:\n  ~~~\n  sample\n\n  ~~~\nVerification: real",
    "- ~~~\n  \t~~~\nVerification: real",
    "-\n\n  ~~~\n  sample\n\n~~~\nVerification: real\n~~~",
    "-   \t~~~\n  Verification: real",
    ">\t\t~~~\nVerification: real",
    "10. Task\n\n    Verification: passed",
    "- Task\n  ## Verification\n  - npm test passed",
    "- Task\n  ## Verification\n      ## Code block",
    "> Some quote\n\nVerification: real",
    "\u00A0~~~\nVerification: real\n~~~",
    "## Verification\nVerification\n===\nPassed",
    "- Verification:\n  npm test passed",
    "Intro\n- Verification\n  ===\n  Passed",
    "## Verification\n-\n  ## Nested",
    "Verification: npm test passed\nand lint passed\n---",
    "Verification.\u2028Passed",
    "Verification.\u2029Passed",
    "Verification: <!-- note --> npm test passed",
    "## Verification\n<!-- note --> npm test passed",
    "## Verification\n<!--\nplaceholder\n-->\nnpm test passed",
    "## Verification\n<!--\n## Next\n-->\nnpm test passed",
    "## Verification\n<!--\nplaceholder\n--> npm test passed",
    "## Verification\n```html\n<!-- verified output -->\n```",
    "## Verification\n    <!-- indented code -->",
    "## Verification\n`<!-- literal -->`",
    "## Verification\nVerified `<!--` handling",
    "- Example:\n  <!--\n  comment inside list\n\nVerification: real",
    "## Verification\n<!-- a --> npm test passed <!--\nmore\n-->",
    "Verification: <!--\ntodo\n--> npm test passed",
    "Verification: <!--\ntodo\n-->\nnpm test passed",
    "Intro `code <!--\n`\nVerification: real\n-->",
    "## Verification\n`<!--\nliteral\n-->`",
    "## Verification <!-- required -->\nnpm test passed",
    "## Verification: <!-- required --> passed",
    "## <!-- note --> Verification\nnpm test passed",
    "## Verification <!-- a --> ##\nPassed",
    "## Verification\n```md\n[//]: # (TODO)\n```",
    "## Verification\n    [//]: # (TODO)",
    "## Verification\n`[//]: # (TODO)`",
    "## Verification\n[//]: # (TODO)\nnpm test passed",
    "## Verification\n[//]: # (TODO)\n---\nPassed",
    "[//]: # (TODO)\nVerification: real",
    "[//]: # (TODO)\nVerification\n===\nPassed",
    "## Verification\n[not a ref def]",
    "## Verification\n[//]: # (TODO)\n    [b]: # (not a ref def due to 4 spaces)",
    "## Verification\n\\``<!--",
    "> [//]: # (TODO)\n> ---\nVerification: real",
    "## Verification\n[test log](https://example.com)",
    "## Verification\n<https://example.com>",
    "## Verification\n<span>npm test passed</span>",
    "## Verification\n```html\n<span></span>\n```",
    "## Verification\n`<span>`",
    "## Verification\n    <span></span>",
    "## Verification\n`&nbsp;`",
    "## Verification\n```\n&#x200B;\n```",
    "## Verification\n    &nbsp;",
    "## Verification\n\\&nbsp;",
    "## Verification\n&amp;",
    "## Verification\n&#65;",
    "## Verification\n&#0;",
    "## Verification\n&#xD800;",
    "## Verification\n&#x110000;",
    "## Verification\n&NBSP;",
    "## Verification\n&toString;",
    "Verification.&nbsp;Passed",
    "Verification.&#160;Passed",
    "## Verification &nbsp;\nnpm test passed",
    "Verification: &nbsp; npm test passed",
  ]) {
    assert.equal(hasVerificationNote(accepted), true, accepted);
  }
  for (const rejected of [
    "",
    null,
    undefined,
    "All fixed.",
    "Verification.",
    "**Verification.**",
    "Verification:",
    "**Verification:**",
    "Verification: ***",
    "Verification:\u2028",
    "验证。\r",
    "Verification:\uFE0F",
    "Verification.\uFE0F",
    "Verification:\u{E0100}",
    "验证：",
    "验证。",
    "**验证。**",
    "验证：\u200B",
    "Verification.\u200B",
    "## Verification",
    "## Verification\n\n",
    "## Verification\n\u200B",
    "## Verification\n\u034F",
    "## Verification\n- ",
    "## Verification\n>",
    "## Verification\n> ",
    "## Verification\n1. ",
    "## Verification\n1) ",
    "## Verification\n> - \u200B\uFE0F**",
    "## Verification\n**Verification**",
    "## Verification\nVerification",
    "## Verification\n验证",
    "## Verification\n- **Verification**",
    "## Verification\n- **Verification:**",
    "## Verification\n> 验证：",
    "## Verification\n---",
    "## Verification\n> ---",
    "## Verification\n- --",
    "## Verification\n> - --",
    "## Verification\n- * * *",
    "## Verification\n1. - --",
    "Verification: - --",
    "## Verification: ---\u200B ###",
    "Verification: ## Verification: ###",
    "## Verification\n***",
    "## Verification\n___",
    "## Verification\n**",
    "## Verification\n**Verification.**",
    "Verification:\n验证：",
    "Verification: 验证：",
    "## Verification\n```\n```",
    "## Verification\n~~~\nVerification:\n~~~",
    "## Verification\n- ```text\n  ```",
    "## Verification\n> ```text\n> ```",
    "## Verification\n## Next section\nfoo",
    "## Verification\n\nNext steps\n----------\nUnrelated work",
    "## Verification\nNext\nsteps\n-----\nAlready shipped",
    "About\nVerification\n===\nAlready shipped",
    "Verification\n============\n",
    "Verification\n============",
    "Verification\n------------\nNext steps\n----------\nUnrelated work",
    "Verification:\n===",
    "**Verification.**\n## Next section\nfoo",
    "Verification:\n## Next section\nfoo",
    "## Verification: ##",
    "## Verification. ##",
    "    Verification: fake",
    "\tVerification: fake",
    "    ## Verification\n    Passed",
    "    Verification\n    ===\n    Passed",
    "```markdown\nVerification: npm test passed\n```",
    "```markdown\n## Verification\nnpm test passed\n```",
    "```markdown\n> ```\nVerification: fake\n```",
    "```markdown\n    ```\nVerification: fake\n```",
    "~~~\n验证：通过\n~~~",
    "- ~~~text\n  Verification: fake\n  ~~~",
    "- ~~~\n  example\n\n~~~\nVerification: fake\n~~~",
    "- > ~~~\n  > example\n> ~~~\n> Verification: fake\n> ~~~",
    "> - ~~~\n>   example\n> ~~~\n> Verification: fake\n> ~~~",
    "## Verification\n- ~~~\n\n## Next\nreal",
    "- ~~~md\n      ~~~\n  Verification: fake\n  ~~~",
    "1. ```md\n   Verification: fake\n   ```",
    "1) ```md\n   ## Verification\n   Passed\n   ```",
    "> ```text\n> Verification: fake\n> ```",
    "> ~~~\n> example\n\n~~~\nVerification: fake\n~~~",
    "> > ~~~text\n> > Verification: fake\n> > ~~~",
    "> - ```md\n>   Verification: fake\n>   ```",
    "````markdown\n```\nVerification: nested\n```\n````",
    "I skipped verification: nothing ran",
    "No verification. Looks fine.",
    "Verification steps were skipped.",
    "Verification: TODO\n\nSee the PR for details.",
    "验证：待补。\n\n建议明天再看。",
    "Verification: `TODO`",
    "Verification: _TBD_",
    "## 验证\n- [ ] TODO",
    "验证：`待补`",
    "Verification.txt was updated.",
    "- Example:\n  ~~~\n  sample\n\n~~~\nVerification: fake\n~~~",
    "## Verification\n- ~~~\n  \t~~~",
    "## Verification\n- ~~~\n\t~~~",
    "- ~~~\n\t  ~~~\n  Verification: fake\n  ~~~",
    "- Example:\n\n  ~~~\n  sample\n\n~~~\nVerification: fake\n~~~",
    "- Outer\n  - Inner\n    ~~~\n    sample\n\n  ~~~\n  Verification: fake\n  ~~~",
    "- Example:\n  > ~~~\n  > sample\n> ~~~\n> Verification: fake\n> ~~~",
    "> - Example:\n>   ~~~\n>   sample\n>\n> ~~~\n> Verification: fake\n> ~~~",
    "10. Example:\n    ~~~\n    sample\n\n~~~\nVerification: fake\n~~~",
    "- First line\nlazy line\n  ~~~\n  sample\n\n~~~\nVerification: fake\n~~~",
    ">\t~~~\n> Verification: fake\n> ~~~",
    "> \t~~~\n> Verification: fake\n> ~~~",
    "  \tVerification: fake",
    "- Task\n  ## Verification\n\t~~~\n\t~~~",
    "- Task\n  ## Verification\n    ## Next\n    Unrelated",
    "- Example\n\t\tcontinued\nlazy\n  ~~~\n~~~\nVerification: fake\n~~~",
    "~~~\n~~~\u00A0\nVerification: fake\n~~~",
    "- Task\n  ## Verification\n- Next task",
    "- Task\n  ## Verification\n\nNext paragraph",
    "- Task\n  ## Verification\n  Next\n  ---\n  Unrelated",
    "> Some quote\n> Verification: fake",
    "> Some quote\nVerification: fake",
    "- ~~~\n  sample\n\u00A0\n~~~\nVerification: fake\n~~~",
    "~~~\n\u00A0~~~\nVerification: fake\n~~~",
    "- Verification:\n- Next item",
    "## Verification\n- Verification\n  ===",
    "## Verification\n> Verification\n> ===",
    "- Task\n  ## Verification\n~~~\nnpm test passed\n~~~",
    "- Task\n  ## Verification\n-\n  Unrelated",
    "~~~\n~~~\u2028\nVerification: fake\n~~~",
    "Verification.\u2028",
    "Verification:\nand unrelated\n---",
    "> Verification: fake\n> and more\n> ---",
    "## Verification\n<!-- Add test results here -->\n## Next",
    "## Verification\n<!--\nAdd test results here\n-->\n## Next",
    "## Verification\n<!-- a --> <!-- b -->",
    "## Verification\n<!--> <!--->",
    "## Verification\n- <!-- placeholder -->",
    "## Verification\n> <!-- placeholder -->",
    "Verification: <!-- todo -->",
    "<!--\nVerification: fake\n-->",
    "- Task\n  ## Verification\n  <!--\n  todo\n  -->\n  ## Next\n  Unrelated",
    "## Verification\n<!-- a --> <!--\nAdd test results here\n-->\n## Next",
    "<!-- a --> <!--\nVerification: fake\n-->",
    "Verification: <!--\nAdd test results here\n-->",
    "Intro <!--\nVerification: fake\n-->",
    "## Verification\nVerification:\n    <!-- indented paragraph continuation -->\n## Next",
    "Verification: <!--\ncomment\n-->\n---",
    "Example `one\ntwo` <!--\nVerification: `fake`\n-->",
    "Example `code\nVerification: fake\nend`",
    "## Verification <!-- required -->",
    "## Verification: <!-- required -->",
    "## Verification\n\n[//]: # (TODO)\n\n## Next",
    "## Verification\n\n[//]: <> (TODO)\n\n## Next",
    "## Verification\n- [//]: # (TODO)\n## Next",
    "## Verification\n[//]: # (TODO)\n---",
    "## Verification\n[ref]:\n  https://example.com\n  (multiline title)\n\n## Next",
    "[//]: # (Verification: fake)",
    "[Verification:]: # (fake)",
    "## Verification\n[a]: <https://example.com>\n[b]: /path 'title'\n## Next",
    "## Verification\n[//]: # (TODO)\n===\n---\nUnrelated",
    "> [//]: # (TODO)\n> ===\nVerification: fake",
    "- Task\n  ## Verification\n- [//]: # (TODO)\n  ---\n  Unrelated",
    'See [log](/log "Details\nVerification: fake\nend")',
    'See [log](/log\n"Details\nVerification: fake\nend")',
    'See [log](</a b> \'Details\nVerification: fake\')',
    'See [log](/log (Details\nVerification: fake))',
    'See [log](https://en.wikipedia.org/wiki/Foo_(bar) "a \\"b\\"\nVerification: fake")',
    'See [![alt](img.png)](/log "Details\nVerification: fake\nend")',
    'Intro <span title="Details\nVerification: fake\nend">text</span>',
    "## Verification\n<span></span>\n## Next",
    "Verification: &nbsp;",
    "## Verification\n&#x200B;",
    "## Verification\n&#xE0100;",
    "## Verification\n&#917760;",
    "## Verification\n&#160;&#8203;&ZeroWidthSpace;&shy;&zwj;&zwnj;&lrm;&rlm;&NoBreak;&Tab;&NewLine;",
    "Some text&#10;Verification: fake",
    "Some text&NewLine;Verification: fake",
    "## Verification\n&nbsp;---",
    "## Verification\n&nbsp;Verification:",
  ]) {
    assert.equal(hasVerificationNote(rejected), false, String(rejected));
  }
});

test("hasVerificationNote runs in linear time on pathological inputs", () => {
  const n = 2000;
  const inputs = [
    " ".repeat(n) + "x",
    "# " + " ".repeat(n) + "x",
    "## Verification" + " ".repeat(n) + "x",
    "*".repeat(n) + "Verification" + "*".repeat(n) + "x",
    "Verification:\n".repeat(n),
    "## " + " ".repeat(n) + "#".repeat(n) + "x",
    "a" + " ".repeat(n * 5) + "b",
    "## Verification\n" + "a\nVerification:\n".repeat(n) + "-----",
  ];
  const started = performance.now();
  for (const input of inputs) {
    assert.equal(hasVerificationNote(input), false);
  }
  const elapsedMs = performance.now() - started;
  assert.ok(elapsedMs < 100, `pathological inputs took ${elapsedMs.toFixed(2)}ms`);

  for (const input of [
    "#" + " ".repeat(16000) + "\u2028x",
    "~".repeat(16000) + "\u2028x",
    "a\n".repeat(16000),
    "验证：".repeat(16000),
    "## Verification" + " ".repeat(32000) + "x",
  ]) {
    const start = performance.now();
    assert.equal(hasVerificationNote(input), false);
    const ms = performance.now() - start;
    assert.ok(ms < 100, `n=16000 input took ${ms.toFixed(2)}ms`);
  }
  for (const [input, expected] of [
    ["## Verification: ".repeat(4096) + "x" + "#".repeat(4096), true],
    ["Verification: ## Verification: ".repeat(2048) + "x" + "#".repeat(2048), true],
    ["Verification: ".repeat(4096) + "x" + "-".repeat(4096), true],
    ["## Verification\n" + "- ".repeat(4096) + "x", true],
    ["## Verification\n" + "- ".repeat(4096) + "- - -", false],
    ["- ".repeat(2048) + "a\n" + "\n".repeat(2048), false],
    ["- ".repeat(2048) + "a\n" + "a\n".repeat(2048), false],
    ["- ".repeat(2048) + "~~~\n" + "\n".repeat(2048) + "~~~\nVerification: fake\n~~~", false],
    ["## Verification\n" + "<!--".repeat(4096), false],
    ["## Verification\n" + "` ".repeat(4096) + "<!-- x -->", true],
    ["## Verification\n" + "<!--\n" + "a\n".repeat(4096) + "-->", false],
    ["a <!--\n".repeat(4096), false],
    ["Verification: <!--\n" + "a\n".repeat(4096) + "-->", false],
    ["## Verification\n" + Array.from({ length: 180 }, (_, i) => "`".repeat(i + 1) + " ").join("") + "<!-- x -->", true],
    [
      (() => {
        const ticks = Array.from({ length: 256 }, (_, i) => "`".repeat(i + 1));
        return ticks.map((t) => `a ${t} <!--\n`).join("") + "a\n".repeat(256 * 256) + `a ${ticks.join(" ")}`;
      })(),
      false,
    ],
    ["[//]: # (a)\n".repeat(2048) + "[broken", false],
    ["[a]" + "](a(".repeat(4096) + ")", false],
    ["[a]" + "](\"".repeat(4096), false],
    ["<a ".repeat(4096), false],
    ["<a b=\"".repeat(4096), false],
    ["<a" + " a=\"<a b=' d=\" x='".repeat(4096) + "' \" !>", false],
    ["## Verification\n" + "&nbsp;".repeat(4096), false],
  ]) {
    const start = performance.now();
    assert.equal(hasVerificationNote(input), expected);
    const ms = performance.now() - start;
    assert.ok(ms < 100, `linear-time input took ${ms.toFixed(2)}ms`);
  }
});

test("verification reminders apply once to opted-in active sessions", async (t) => {
  const { pluginData, load } = await fixture(t);
  const home = path.join(pluginData, "home");
  const input = await load("activate.json");
  const stop = { ...input, hook_event_name: "Stop", last_assistant_message: "Complete." };
  const options = { pluginData, home };
  await handleHook(input, options);
  assert.equal(await handleHook(stop, options), null);
  await fs.mkdir(path.join(home, ".lyrastack"), { recursive: true });
  await fs.writeFile(path.join(home, ".lyrastack/config.json"), '{"require_verification":true}');
  const blocked = await handleHook(stop, options);
  assert.equal(blocked.decision, "block");
  assert.match(blocked.reason, /Verification\./);
  assert.match(blocked.reason, /Verification:/);
  assert.match(blocked.reason, /验证。/);
  assert.match(blocked.reason, /验证：/);
  for (const missing of [
    undefined,
    "",
    "Verification.",
    "**Verification.**",
    "Verification:",
    "验证：",
    "Verification: TODO",
    "验证：待补",
    "## Verification\n- **TBD**",
    "验证。待验证。",
    "## Verification\n## Next section\nfoo",
    "I skipped verification: nothing ran",
    "No verification. Looks fine.",
    "Verification steps were skipped.",
  ]) {
    assert.equal((await handleHook({ ...stop, last_assistant_message: missing }, options)).decision, "block", String(missing));
  }
  for (const patch of [
    { stop_hook_active: true },
    { last_assistant_message: "验证：未运行，缺少依赖。" },
    { last_assistant_message: "Verification: npm test passed" },
    { last_assistant_message: "**Verification.** End to end via CDP." },
    { last_assistant_message: "验证。单元测试通过。" },
    { last_assistant_message: "**Verification.**\nRan npm test." },
    { last_assistant_message: "## Verification\n- npm test passed" },
    { last_assistant_message: "### 验证\n\n已运行单测。" },
    { session_id: "other" },
  ]) {
    assert.equal(await handleHook({ ...stop, ...patch }, options), null, JSON.stringify(patch));
  }
});

test("concurrent hook calls recover an abandoned owner without losing opt-out", async (t) => {
  const { pluginData, load } = await fixture(t);
  const input = await load("activate.json");
  await handleHook(input, { pluginData });
  const { state, receipt } = statePaths(pluginData, input.session_id);
  const lock = state + ".lock";
  const marker = path.join(lock, "00000000-0000-4000-8000-000000000001");
  await fs.mkdir(marker, { recursive: true });
  await fs.utimes(marker, 1, 1);
  await fs.utimes(lock, 1, 1);
  await Promise.all(["disable $poteto-mode", "continue", "continue"].map(prompt =>
    handleHook({ ...input, prompt }, { pluginData })));
  for (const file of [state, receipt, lock]) await assert.rejects(fs.stat(file), { code: "ENOENT" });
});
