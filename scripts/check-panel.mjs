import { execFile, execFileSync, spawn } from "node:child_process";
import { mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { checkCrew } from "./crew-check.mjs";
import { hostQuery } from "./host-query.mjs";
import { isNodeCommand } from "./crew.mjs";
import { invocation, resolveBinary } from "./provider-registry.mjs";
import { workflowSeats } from "./routes.mjs";

const cli = fileURLToPath(new URL("./panel-cli.mjs", import.meta.url));
const timeoutMs = 150000;
const prompt =
  "Review only this synthetic JS expression. No tools, network or files. For integers x, x>2 && x<=5 is supposed to accept [2,5). Return only the two wrong inputs in ascending order as a JSON array.";
const fail = (code) => Object.assign(new Error(code), { code });
const provider = (seat) => (typeof seat === "string" ? seat : "codex");
const safeId = (value) =>
  typeof value === "string" && /^[a-z0-9_.+-]+(?:\/[a-z0-9_.+-]+)?$/i.test(value) && value.length <= 128
    ? value
    : null;

function invoke(bin, args, cwd, input = "", timeout = timeoutMs) {
  if (!bin) throw fail("CLI_UNAVAILABLE");
  return new Promise((resolve, reject) => {
    const child = execFile(
      ...invocation(bin, args, { cwd, timeout, windowsHide: true, maxBuffer: 4 * 1024 * 1024 }),
      (err, stdout) => {
        if (err && !stdout) reject(fail(err.killed ? "TIMEOUT" : "PROCESS_FAILED"));
        else resolve({ ok: !err, stdout });
      },
    );
    child.stdin?.on("error", () => {});
    child.stdin?.end(input);
  });
}

export async function native(binary, repo, seat, catalog) {
  if (
    !catalog?.some(
      (m) =>
        m.model === seat.model &&
        m.supportedReasoningEfforts.some((e) => e.reasoningEffort === seat.reasoning_effort),
    )
  )
    throw fail(catalog ? "PAIR_UNAVAILABLE" : "CATALOG_UNAVAILABLE");
  const r = await invoke(
    binary,
    [
      "exec",
      "--ignore-user-config",
      "--ignore-rules",
      "--ephemeral",
      "--sandbox",
      "read-only",
      "--json",
      "--model",
      seat.model,
      "--effort",
      seat.reasoning_effort,
      "-",
    ],
    repo,
    prompt,
  );
  if (!r.ok) throw fail("NATIVE_EXIT");
  const events = [];
  for (const line of r.stdout.split(/\r?\n/)) {
    if (!line.trimStart().startsWith("{")) continue;
    try {
      events.push(JSON.parse(line));
    } catch {
      continue;
    }
  }
  const turn = events.findLast((e) => e.type === "turn.completed");
  if (!turn || events.some((e) => e.type === "turn.failed")) throw fail("NATIVE_FAILED");
  const answer = events.findLast((e) => e.type === "item.completed" && e.item?.type === "agent_message")?.item
    .text;
  return { answer, reportedModel: turn.model ?? null };
}

function launchDesktop() {
  if (process.platform !== "win32" || !process.env.LOCALAPPDATA) throw fail("DESKTOP_LAUNCH_UNAVAILABLE");
  const exe = path.join(process.env.LOCALAPPDATA, "Programs", "DeepSeek Harness", "DeepSeek Harness.exe");
  return new Promise((resolve, reject) => {
    const child = spawn(exe, [], { cwd: path.dirname(exe), detached: true, windowsHide: true, stdio: "ignore" });
    child.once("error", () => reject(fail("DESKTOP_LAUNCH_FAILED")));
    child.once("spawn", () => {
      child.unref();
      resolve();
    });
  });
}

async function crew(binary, repo, startDesktop) {
  const r = await invoke(binary, ["mcp", "get", "dsh-crew", "--json"], repo, "", 15000);
  if (!r.ok) throw fail("CREW_UNREGISTERED");
  const { enabled, transport } = JSON.parse(r.stdout);
  const server = transport?.args?.[0];
  if (
    !enabled ||
    !transport ||
    !isNodeCommand(transport.command) ||
    !Array.isArray(transport.args) ||
    transport.args.length !== 1 ||
    transport.env?.DSH_CREW_MAX_PERMISSION !== "read-only" ||
    !path.isAbsolute(server) ||
    !server.replaceAll("\\", "/").endsWith("/dsh-crew-x/lib/server.mjs")
  )
    throw fail("CREW_REGISTRATION");
  const brief = prompt.replace(
    "Return only",
    "After the required Crew verdict and findings, put on the very last line only",
  );
  return checkCrew({ server, repo, prompt: brief, timeoutMs, desktopOnly: true, startDesktop });
}

function fixture(repo) {
  const env = { ...process.env, GIT_CONFIG_GLOBAL: path.join(repo, "no-config"), GIT_CONFIG_NOSYSTEM: "1" };
  for (const key of Object.keys(env))
    if (
      /^GIT_(DIR|WORK_TREE|INDEX_FILE|COMMON_DIR|OBJECT_DIRECTORY|ALTERNATE_OBJECT_DIRECTORIES|CONFIG_COUNT|CONFIG_PARAMETERS)$/i.test(
        key,
      )
    )
      delete env[key];
  const binary = resolveBinary("git");
  const git = (...args) =>
    execFileSync(...invocation(binary, args, { cwd: repo, env, windowsHide: true, timeout: 15000, stdio: "ignore" }));
  git("init", "--quiet");
  writeFileSync(path.join(repo, "sample.js"), "const inside = x => x > 2 && x <= 5;\n");
  git("add", "sample.js");
  git("-c", "user.name=Fixture", "-c", "user.email=fixture@example.invalid", "commit", "-qm", "Test interval");
}

async function probe(seat, binary, catalog, startDesktop, providers) {
  const repo = mkdtempSync(path.join(tmpdir(), "lyra-check-"));
  try {
    fixture(repo);
    const id = provider(seat);
    if (id === "codex") return await native(binary, repo, seat, catalog);
    if (id === "inherit-parent") throw fail("NO_PARENT");
    if (providers[id].kind === "mcp") {
      if (id !== "dsh-crew-x") throw fail("UNSUPPORTED_PROVIDER");
      return await crew(binary, repo, startDesktop);
    }
    const r = await invoke(
      { command: process.execPath, args: [] },
      [cli, id, "--execute", "--receipt", "--repo", repo, "--timeout-ms", String(timeoutMs)],
      repo,
      prompt,
      timeoutMs + 60000,
    );
    const data = JSON.parse(r.stdout);
    if (!r.ok && data.status !== "error") throw fail("CLI_FAILED");
    return data;
  } finally {
    rmSync(repo, { recursive: true, force: true, maxRetries: 5 });
  }
}

export async function measure(seat, run) {
  const start = performance.now();
  const row = {
    provider: provider(seat),
    model: safeId(seat.model),
    effort: safeId(seat.reasoning_effort),
    reportedModel: null,
    status: "error",
  };
  try {
    const data = await run();
    row.model = safeId(data.model) ?? row.model;
    row.effort = safeId(data.effort) ?? row.effort;
    row.reportedModel = safeId(data.reportedModel);
    if (row.provider === "dsh-crew-x") {
      row.hubBefore = safeId(data.hubBefore);
      row.hubAfter = safeId(data.hubAfter);
    }
    if (data.status === "error") throw fail(data.code);
    if (typeof data.answer !== "string" || !data.answer.trim()) throw fail("EMPTY_REPLY");
    let answer = data.answer.trim();
    if (row.provider === "dsh-crew-x" && /^VERDICT:\s*(?:FAIL|PASS)\s*\r?\nFINDINGS:/i.test(answer)) {
      answer = answer.split(/\r?\n/).at(-1).trim();
    }
    row.status = /^(?:•\s*)?\[\s*2\s*,\s*5\s*\]$/.test(answer) ? "ok" : "unexpected_answer";
  } catch (error) {
    row.code = /^[A-Z][A-Z_0-9]{1,48}$/.test(error?.code ?? "") ? error.code : "CHECK_FAILED";
  }
  row.durationMs = Math.round(performance.now() - start);
  return row;
}

async function main() {
  const { values } = parseArgs({
    options: {
      "start-desktop": { type: "boolean" },
      live: { type: "boolean" },
      only: { type: "string" },
      role: { type: "string", default: "interrogate reviewers" },
      "project-root": { type: "string" },
      codex: { type: "string" },
    },
  });
  const { role, only, "project-root": root } = values;
  if (root === "" || root?.split(/[\\/]/).includes("..") || only === "" || values.codex === "")
    throw fail("INVALID_ARGUMENTS");
  const { seats: configured, providers } = workflowSeats(role, root);
  const seats = configured.filter((seat) => only === undefined || provider(seat) === only);
  if ((!seats.length && values.live) || seats.length > 16) throw fail("SELECT_ONE_TO_SIXTEEN_CONFIGURED_SEATS");
  if (!values.live) {
    const preview = { live: false, configured: seats.length > 0, role, seats };
    if (!seats.length)
      preview.nextStep = "Run $lyrastack:setup-pstack or node scripts/routes.mjs apply --scope user --preset portable";
    return preview;
  }
  let binary;
  if (seats.some((seat) => ["codex", "dsh-crew-x"].includes(provider(seat)))) {
    try {
      binary = resolveBinary(values.codex ?? "codex");
    } catch {
      binary = null;
    }
  }
  const started = performance.now();
  let catalog;
  if (binary && seats.some((s) => provider(s) === "codex")) {
    const cwd = mkdtempSync(path.join(tmpdir(), "lyra-catalog-"));
    try {
      catalog = (await hostQuery(binary.resolvedPath, { cwd, env: process.env }, "model/list", { limit: 100 })).data;
    } catch {
      catalog = null;
    } finally {
      rmSync(cwd, { recursive: true, force: true, maxRetries: 5 });
    }
  }
  const results = await Promise.all(
    seats.map((s) =>
      measure(s, () => probe(s, binary, catalog, values["start-desktop"] ? launchDesktop : undefined, providers)),
    ),
  );
  const passed = results.filter((r) => r.status === "ok").length;
  if (passed !== results.length) process.exitCode = 1;
  return {
    live: true,
    role,
    durationMs: Math.round(performance.now() - started),
    passed,
    results,
  };
}

function canonical(p) {
  try {
    return realpathSync(p);
  } catch {
    return path.resolve(p);
  }
}

if (process.argv[1] && canonical(process.argv[1]) === canonical(fileURLToPath(import.meta.url))) {
  try {
    console.log(JSON.stringify(await main(), null, 2));
  } catch (e) {
    console.error(
      e.code === "SELECT_ONE_TO_SIXTEEN_CONFIGURED_SEATS"
        ? e.code
        : "Check arguments and user workflow configuration",
    );
    process.exitCode = 2;
  }
}
