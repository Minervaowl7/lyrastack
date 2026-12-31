import { execFile, spawn } from "node:child_process";
import { realpathSync } from "node:fs";
import { setTimeout as delay } from "node:timers/promises";
import { createInterface } from "node:readline";
import path from "node:path";
import { promisify } from "node:util";
import { crewRequest, isNodeCommand } from "./crew.mjs";

const execute = promisify(execFile);
const failure = (code) => Object.assign(new Error(code), { code });

function connect(server, repo, signal) {
  const child = spawn(process.execPath, [server], {
    cwd: repo,
    windowsHide: true,
    stdio: ["pipe", "pipe", "ignore"],
    signal,
    env: { ...process.env, DSH_CREW_MAX_PERMISSION: "read-only" },
  });
  const exited = process.platform === "win32" && child.pid
    ? new Promise((resolve) => child.once("exit", resolve))
    : undefined;
  const lines = createInterface({ input: child.stdout });
  const responses = lines[Symbol.asyncIterator]();
  child.on("error", () => lines.close());
  child.stdin.on("error", () => lines.close());
  let id = 0;

  async function send(method, params, notify = false) {
    const message = { jsonrpc: "2.0", method, params };
    if (!notify) message.id = ++id;
    child.stdin.write(JSON.stringify(message) + "\n");
    if (notify) return;
    for (;;) {
      const { done, value } = await responses.next();
      if (done) throw failure("CREW_DISCONNECTED");
      const reply = JSON.parse(value);
      if (reply.id !== id) continue;
      if (reply.error || !reply.result) throw failure("CREW_PROTOCOL");
      return reply.result;
    }
  }
  return {
    async initialize() {
      await send("initialize", {
        protocolVersion: "2025-03-26",
        capabilities: {},
        clientInfo: { name: "lyrastack", version: "0.5.1" },
      });
      await send("notifications/initialized", {}, true);
    },
    async invoke(name, args = {}) {
      const reply = await send("tools/call", { name, arguments: args });
      if (reply.isError) throw failure("CREW_REFUSED");
      return JSON.parse(reply.content[0].text);
    },
    close() {
      lines.close();
      child.stdin.end();
      child.kill();
      return exited;
    },
  };
}

function watcherTokens(command) {
  if (typeof command !== "string" || /[\0\r\n]/.test(command)) throw failure("CREW_BAD_WATCHER");
  const token = /[ \t]*(?:"([^"]*)"|'([^']*)'|([^ \t"']+))(?=[ \t]|$)/y;
  const tokens = [];
  const line = command.trim();
  while (token.lastIndex < line.length) {
    const match = token.exec(line);
    if (!match) throw failure("CREW_BAD_WATCHER");
    tokens.push(match[1] ?? match[2] ?? match[3]);
  }
  return tokens;
}

async function watch(server, dispatch, signal, cwd) {
  const { id, hub_url: hub, watch_cmd: command } = dispatch;
  if (
    !dispatch.ok ||
    typeof id !== "string" ||
    !/^hub-[a-zA-Z0-9_-]+$/.test(id) ||
    dispatch.job_ids?.length !== 1 ||
    dispatch.job_ids[0] !== id
  )
    throw failure("CREW_BAD_JOB");
  const watcher = path.resolve(path.dirname(server), "../scripts/dsh-watch.mjs");
  if (
    typeof hub !== "string" ||
    !/^https?:\/\/(?:127\.0\.0\.1|localhost|\[::1\]):\d{1,5}\/?$/.test(hub) ||
    !Number(new URL(hub).port)
  )
    throw failure("CREW_BAD_HUB");
  const args = ["--job", id, "--mode", "any", "--coalesce", "0", "--deadline", "0", "--hub-url", hub];
  const [node, script, ...received] = watcherTokens(command);
  if (
    !isNodeCommand(node) ||
    !script ||
    path.relative(watcher, path.resolve(cwd, script.replaceAll("\\", "/"))) !== "" ||
    received.length !== args.length ||
    received.some((arg, i) => arg !== args[i])
  )
    throw failure("CREW_BAD_WATCHER");
  await execute(process.execPath, [watcher, ...args], { cwd, windowsHide: true, signal });
}

export async function checkCrew({ server, repo, prompt, timeoutMs = 180000, desktopOnly = false, startDesktop }) {
  const signal = AbortSignal.timeout(timeoutMs);
  let mcp;
  let originalTarget;
  let stage = "CREW_CONNECTION";
  try {
    const entry = realpathSync(server);
    const cwd = realpathSync(repo);
    if (!path.isAbsolute(server) || path.basename(entry) !== "server.mjs") throw failure("CREW_BAD_SERVER");
    mcp = connect(entry, cwd, signal);
    await mcp.initialize();
    stage = "CREW_CONFIG";
    let config = await mcp.invoke("dsh_worker_config");
    let hubBefore;
    if (desktopOnly) {
      if (!config.enabled || config.max_permission !== "read-only" || config.hub_target === "web")
        throw failure("CREW_DESKTOP_DISABLED");
      if (config.hub_target === "auto") {
        originalTarget = config.hub_target;
        config = await mcp.invoke("dsh_worker_config", { hub_target: "desktop" });
      }
      if (config.hub_target !== "desktop") throw failure("CREW_DESKTOP_DISABLED");
      if (
        config.hub_reachable === false &&
        startDesktop &&
        config.hub_auto_start === true &&
        config.enabled === true &&
        config.max_permission === "read-only"
      ) {
        hubBefore = "offline";
        await startDesktop();
        const deadline = Date.now() + 45000;
        do {
          await delay(1000, undefined, { signal });
          config = await mcp.invoke("dsh_worker_config", { hub_target: "desktop" });
        } while (config.hub_reachable === false && Date.now() < deadline);
      }
      if (config.hub_target !== "desktop" || !config.hub_reachable || config.active_hub_kind !== "desktop")
        throw failure("CREW_DESKTOP_OFFLINE");
    }
    if (config.max_permission !== "read-only") throw failure("CREW_PERMISSION");
    const request = crewRequest({ config, task: prompt }, cwd);
    const model = config.bindings[request.arguments.tier].model;
    stage = "CREW_DISPATCH";
    const dispatch = await mcp.invoke(request.name, request.arguments);
    stage = "CREW_WATCH";
    await watch(entry, dispatch, signal, cwd);
    stage = "CREW_RESULT";
    const job = await mcp.invoke("dsh_worker_result", { job_id: dispatch.id, full_reply: true });
    if (
      job.id !== dispatch.id ||
      job.status !== "done" ||
      job.permission !== "read-only" ||
      typeof job.result !== "string" ||
      !job.result.trim()
    )
      throw failure("CREW_NO_RESULT");
    return {
      answer: job.result,
      model,
      reportedModel: job.model ?? null,
      effort: job.effort ?? null,
      hubBefore: hubBefore ?? (config.hub_reachable ? config.active_hub_kind : "offline"),
      hubAfter: dispatch.hub_target,
    };
  } catch (error) {
    if (signal.aborted) throw failure("CREW_TIMEOUT");
    throw failure(/^CREW_[A-Z_]+$/.test(error.code) ? error.code : stage);
  } finally {
    if (originalTarget) await mcp.invoke("dsh_worker_config", { hub_target: originalTarget }).catch(() => {});
    await mcp?.close();
  }
}
