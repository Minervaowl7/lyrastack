import { spawnSync } from "node:child_process";
import { cpSync, lstatSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { parseArgs } from "node:util";
import { queryModels } from "../../scripts/host-query.mjs";
import { modelIdentity } from "../../scripts/model-identity.mjs";
import { nativeTurn } from "../../scripts/native-turn.mjs";
import { invocation, resolveBinary } from "../../scripts/provider-registry.mjs";
import { cases, fingerprint, grade, prepare, readSkill } from "./cases.mjs";

const env = {};
for (const key of ["USERPROFILE", "HOME", "PATH", "PATHEXT", "LOCALAPPDATA", "APPDATA", "PROGRAMDATA",
  "TEMP", "TMP", "TMPDIR", "SystemRoot", "SystemDrive", "ComSpec", "WINDIR", "HTTPS_PROXY", "HTTP_PROXY",
  "NO_PROXY", "LANG", "NODE_EXTRA_CA_CERTS", "SSL_CERT_FILE", "CODEX_HOME"]) {
  if (process.env[key]) env[key] = process.env[key];
}

function attach(cwd, source) {
  const target = path.join(cwd, ".agents/skills");
  const principles = readdirSync(source).filter(name => name.startsWith("principle-"));
  for (const name of ["how", "why", "poteto-mode", "interrogate", "arena", "in-your-own-words", "unslop",
    "architect", "swarm", "tdd", "setup-pstack", ...principles]) {
    cpSync(path.join(source, name), path.join(target, name), {
      recursive: true,
      filter: file => {
        const entry = lstatSync(file);
        return entry.isDirectory() ? !["node_modules", "scripts", ".git"].includes(path.basename(file))
          : entry.isFile() && /(?:\.md|openai\.yaml)$/.test(file);
      },
    });
  }
  writeFileSync(path.join(cwd, "AGENTS.md"),
    "When a skill is named, read its .agents/skills/<name>/SKILL.md before work. Use only this folder. Work read-only.\n");
}

function run(task, binary, options) {
  const { model, effort, plain, skills } = options;
  const dir = mkdtempSync(path.join(tmpdir(), "dispatch-"));
  const outcome = { id: task.id, ...modelIdentity(model, null), effort, errors: [] };
  try {
    if (!plain) attach(dir, path.resolve(skills || path.join(import.meta.dirname, "../../skills")));
    prepare(dir, task);
    const before = fingerprint(dir);
    const args = [
      "exec", "--ignore-user-config", "--ignore-rules", "--ephemeral", "--no-read-memories", "--no-subagents",
      "--web-search", "disabled", "--disable", "plugins", "--disable", "apps", "--disable", "hooks",
      "--disable", "remote_plugin", "--sandbox", "read-only", "--json", "--model", model, "--effort", effort,
    ];
    if (process.platform === "win32") args.push("--approvals-reviewer", "auto-review", "-c", 'windows.sandbox="unelevated"');
    const start = performance.now();
    const result = spawnSync(...invocation(binary, [...args, "-"], {
      cwd: dir, input: plain ? task.prompt.replace(/^\$[\w-]+\s+/, "") : task.prompt,
      env, windowsHide: true, timeout: 240000, maxBuffer: 8 * 1024 * 1024, encoding: "utf8",
    }));
    outcome.durationMs = Math.round(performance.now() - start);
    if (result.status !== 0) {
      outcome.errors.push(result.error?.code === "ETIMEDOUT" ? "timeout" : "cli-exit");
      return outcome;
    }
    const turn = nativeTurn(result.stdout);
    Object.assign(outcome, modelIdentity(model, turn.reportedModel));
    if (outcome.modelEvidence === "mismatch") outcome.errors.push("model-mismatch");
    const clean = before === fingerprint(dir) && !turn.items.some(item => item.type === "file_change");
    outcome.errors.push(...grade(task, turn, clean));
    const commands = turn.items.filter(item => item.type === "command_execution");
    const requested = task.prompt.match(/^\$([\w-]+)/)?.[1];
    outcome.skillRead = plain || !requested ? null : readSkill(commands, requested);
    if (outcome.skillRead === false) outcome.errors.push("missing-skill-evidence");
    outcome.commands = commands.length;
    outcome.inputTokens = turn.usage?.input_tokens ?? null;
    outcome.cachedTokens = turn.usage?.cached_input_tokens ?? null;
    outcome.outputTokens = turn.usage?.output_tokens ?? null;
    if (options["show-answer"]) outcome.answer = turn.answer;
    return outcome;
  } catch (error) {
    outcome.errors.push(error.code === "NATIVE_FAILED" ? "invalid-turn" : "fixture-error");
    return outcome;
  } finally {
    rmSync(dir, { recursive: true, force: true, maxRetries: 5 });
  }
}

async function main() {
  const { values } = parseArgs({ options: {
    live: { type: "boolean" }, plain: { type: "boolean" }, skills: { type: "string" }, task: { type: "string" },
    model: { type: "string" }, effort: { type: "string" }, "show-answer": { type: "boolean" },
  } });
  const tasks = cases.filter(c => values.task === undefined || c.id === values.task);
  if (!tasks.length || (values.plain && values.skills)) throw Error("Invalid selection");
  if (!values.live) return { live: false, tasks: tasks.map(task => task.id) };
  if (!values.model || !values.effort) throw Error("Specify --model and --effort");
  const binary = resolveBinary("codex");
  if (!binary) throw Error("CLI missing");
  const models = await queryModels(binary.resolvedPath, { env, cwd: tmpdir() });
  if (!models.some(m => m.slug === values.model && m.reasoning_efforts.includes(values.effort)))
    throw Error("Unsupported model or effort");
  const results = tasks.map(task => run(task, binary, values));
  const passed = results.filter(r => !r.errors.length).length;
  if (passed !== results.length) process.exitCode = 1;
  return { live: true, plain: !!values.plain, passed, results };
}

try {
  console.log(JSON.stringify(await main(), null, 2));
} catch {
  console.error("Check the task, CLI and model catalog. Live runs require --live --model <id> --effort <level>.");
  process.exitCode = 2;
}
