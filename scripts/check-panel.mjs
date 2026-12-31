import { execFile, execFileSync, spawn } from "node:child_process";
import { mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { checkCrew } from "./crew-check.mjs";
import { normalizeModels, queryModels } from "./host-query.mjs";
import { isNodeCommand } from "./crew.mjs";
import { modelIdentity, safeId } from "./model-identity.mjs";
import { nativeTurn } from "./native-turn.mjs";
import { invocation, resolveBinary } from "./provider-registry.mjs";
import { workflowSeats } from "./routes.mjs";

const cli = fileURLToPath(new URL("./panel-cli.mjs", import.meta.url));
const timeoutMs = 150000;
const question =
  "Review only this synthetic JS expression. No tools, network or files. For integers x, x>2 && x<=5 is supposed to accept [2,5).";
const answerFormat = "the two wrong inputs in ascending order as a JSON array.";
const prompt = question + " Return only " + answerFormat;
const fail = (code) => Object.assign(new Error(code), { code });
const provider = (seat) => (typeof seat === "string" ? seat : "codex");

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
  if (!catalog) throw fail("CATALOG_UNAVAILABLE");
  const model = normalizeModels(catalog).find(m => m.slug === seat.model);
  if (!model?.reasoning_efforts.includes(seat.reasoning_effort))
    throw fail("PAIR_UNAVAILABLE");
  if (seat.service_tier && !model.service_tiers?.includes(seat.service_tier)) throw fail("TIER_UNAVAILABLE");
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
      "--output-schema",
      path.join(import.meta.dirname, "panel-answer.schema.json"),
      ...(seat.service_tier ? ["--service-tier", seat.service_tier] : []),
      "--model",
      seat.model,
      "--effort",
      seat.reasoning_effort,
      "-",
    ],
    repo,
    question + " Put the two wrong inputs in ascending order in the inputs array.",
  );
  if (!r.ok) throw fail("NATIVE_EXIT");
  const { answer, reportedModel } = nativeTurn(r.stdout);
  let result;
  try {
    result = JSON.parse(answer);
  } catch {
    throw fail("INVALID_ANSWER");
  }
  if (!Array.isArray(result?.inputs) || !result.inputs.every(Number.isInteger) || Object.keys(result).length !== 1)
    throw fail("INVALID_ANSWER");
  return { answer: JSON.stringify(result.inputs), reportedModel };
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
  const { enabled, transport } = JSON.parse(r.stdout) ?? {};
  const server = transport?.args?.[0];
  if (
    enabled !== true ||
    transport?.type !== "stdio" ||
    !isNodeCommand(transport.command) ||
    !Array.isArray(transport.args) ||
    transport.args.length !== 1 ||
    typeof server !== "string" ||
    !path.isAbsolute(server) ||
    !server.replaceAll("\\", "/").endsWith("/dsh-crew-x/lib/server.mjs")
  )
    throw fail("CREW_REGISTRATION");
  const brief = question + " After the required Crew verdict and findings, put on the very last line only " + answerFormat;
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
    ...modelIdentity(seat.model, null),
    effort: safeId(seat.reasoning_effort),
    answerStatus: "unavailable",
    status: "error",
  };
  try {
    const data = await run();
    Object.assign(row, modelIdentity(seat.model ?? data.model, data.reportedModel));
    row.effort = safeId(seat.reasoning_effort ?? data.effort);
    if (row.provider === "dsh-crew-x") {
      row.hubBefore = safeId(data.hubBefore);
      row.hubAfter = safeId(data.hubAfter);
    }
    if (data.status === "error") {
      if (data.code === "MODEL_MISMATCH") {
        row.modelEvidence = "mismatch";
        row.answerStatus = "withheld";
      }
      throw fail(data.code);
    }
    let answer = typeof data.answer === "string" ? data.answer.trim() : "";
    if (row.provider === "dsh-crew-x" && /^VERDICT:\s*(?:FAIL|PASS)\s*\r?\nFINDINGS:/i.test(answer)) {
      answer = answer.split(/\r?\n/).at(-1).trim();
    }
    if (answer) row.answerStatus = /^(?:•\s*)?\[\s*2\s*,\s*5\s*\]$/.test(answer) ? "ok" : "unexpected_answer";
    if (row.modelEvidence === "mismatch") throw fail("MODEL_MISMATCH");
    if (!answer) throw fail("EMPTY_REPLY");
    row.status = row.answerStatus;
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
  const { seats: allSeats, configured, providers } = workflowSeats(role, root);
  const seats = allSeats.filter((seat) => only === undefined || provider(seat) === only);
  if ((!seats.length && values.live) || seats.length > 16) throw fail("SELECT_ONE_TO_SIXTEEN_CONFIGURED_SEATS");
  if (!values.live) {
    const preview = { live: false, configured, role, seats };
    if (!configured)
      preview.nextStep = "Run $lyrastack:setup-pstack or node scripts/routes.mjs apply --scope user --preset portable";
    else if (!seats.length) preview.reason = allSeats.length ? "NO_MATCHING_PROVIDER" : "EMPTY_PANEL";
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
      catalog = await queryModels(binary.resolvedPath, { cwd, env: process.env, format: "raw" });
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
