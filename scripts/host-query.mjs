import { spawn } from "node:child_process";
import { realpathSync } from "node:fs";
import path from "node:path";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { invocation, killProcessTree, resolveBinary } from "./provider-registry.mjs";

async function withHost(binary, { cwd, env } = {}, query) {
  const executable = resolveBinary(binary, process.platform, { pathEnv: env?.PATH ?? env?.Path });
  if (!executable) throw Object.assign(Error("ENOENT: host executable not found or unsafe: " + binary), { code: "ENOENT" });
  const child = spawn(...invocation(
    executable,
    ["--disable", "plugin_discovery_prefetch", "--disable", "remote_plugin", "app-server", "--stdio"],
    { cwd, env, detached: process.platform !== "win32", windowsHide: true, shell: false, stdio: ["pipe", "pipe", "pipe"] },
  ));
  const lines = createInterface({ input: child.stdout });
  const pending = new Map();
  let nextId = 1;
  let stderr = "";
  child.stderr.on("data", (data) => {
    stderr = (stderr + data).slice(-16384);
  });
  const fail = (error) => {
    for (const request of pending.values()) request.reject(error);
    pending.clear();
  };
  child.on("error", fail);
  child.stdin.on("error", fail);
  child.on("exit", (code, signal) => fail(new Error(`Codex app-server exited (${code ?? signal}): ${stderr}`)));
  lines.on("line", (line) => {
    let response;
    try {
      response = JSON.parse(line);
    } catch (error) {
      fail(error);
      return;
    }
    const request = pending.get(response.id);
    if (!request) return;
    pending.delete(response.id);
    if (response.error) request.reject(new Error(JSON.stringify(response.error)));
    else request.resolve(response.result);
  });
  const request = (method, params) =>
    new Promise((resolve, reject) => {
      const id = nextId++;
      const timer = setTimeout(() => {
        pending.delete(id);
        reject(new Error(`Timed out waiting for ${method}: ${stderr}`));
      }, 15000);
      pending.set(id, {
        resolve: (result) => {
          clearTimeout(timer);
          resolve(result);
        },
        reject: (error) => {
          clearTimeout(timer);
          reject(error);
        },
      });
      child.stdin.write(`${JSON.stringify({ id, method, params })}\n`);
    });
  try {
    await request("initialize", {
      clientInfo: { name: "lyrastack", version: "1.0" },
      capabilities: { experimentalApi: false },
    });
    child.stdin.write(`${JSON.stringify({ method: "initialized", params: {} })}\n`);
    return await query(request);
  } finally {
    lines.close();
    child.stdin.destroy();
    child.stdout.destroy();
    child.stderr.destroy();
    if (child.pid !== undefined) {
      if (child.exitCode === null && child.signalCode === null) {
        await new Promise((resolve) => {
          let done = false;
          const finish = () => {
            if (done) return;
            done = true;
            clearTimeout(timer);
            child.off("exit", finish);
            resolve();
          };
          const timer = setTimeout(() => {
            child.off("exit", finish);
            child.unref?.();
            finish();
          }, 1000);
          timer.unref();
          child.once("exit", finish);
          killProcessTree(child, { timeout: 1000 });
          if (child.exitCode !== null || child.signalCode !== null) finish();
        });
      } else if (process.platform !== "win32") {
        killProcessTree(child, { timeout: 1000 });
      }
    }
  }
}

export function hostQuery(binary, options, method, params) {
  return withHost(binary, options, (request) => request(method, params));
}

export function normalizeModels(raw) {
  const models = new Map();
  const list = Array.isArray(raw) ? raw : raw?.data;
  if (!Array.isArray(list)) throw Error("expected model list");
  for (const item of list) {
    const slug = item?.model ?? item?.slug;
    if (typeof slug !== "string" || !slug.trim()) continue;
    const efforts = item.supportedReasoningEfforts ?? item.reasoning_efforts;
    if (!Array.isArray(efforts)) continue;
    if (!models.has(slug)) models.set(slug, { slug, reasoning_efforts: [], family: null });
    const model = models.get(slug);
    for (const tier of Array.isArray(item.serviceTiers) ? item.serviceTiers : []) {
      if (typeof tier?.id !== "string" || !tier.id) continue;
      model.service_tiers ??= [];
      if (!model.service_tiers.includes(tier.id)) model.service_tiers.push(tier.id);
    }
    for (const effort of efforts) {
      const value = effort?.reasoningEffort ?? effort?.reasoning_effort ?? effort;
      if (typeof value === "string" && value.trim() && !model.reasoning_efforts.includes(value.trim()))
        model.reasoning_efforts.push(value.trim());
    }
  }
  return [...models.values()];
}

export function queryModels(binary = "codex", options = {}) {
  return withHost(binary, options, async (request) => {
    const models = [];
    const seen = new Set();
    let cursor;
    for (let page = 0; page < 20; page++) {
      const result = await request("model/list", { limit: 100, cursor });
      if (!Array.isArray(result?.data)) throw Error("invalid model/list response");
      models.push(...result.data);
      cursor = result.nextCursor;
      if (cursor == null || cursor === "") return options.format === "raw" ? models : normalizeModels(models);
      if (typeof cursor !== "string" || seen.has(cursor)) throw Error("invalid or repeated model/list cursor");
      seen.add(cursor);
    }
    throw Error("model/list page limit exceeded");
  });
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
    const { positionals, values } = parseArgs({
      allowPositionals: true,
      options: { codex: { type: "string" }, format: { type: "string", default: "routes" } },
    });
    if (positionals.length !== 1 || positionals[0] !== "models" || !["routes", "raw"].includes(values.format))
      throw Error("usage: host-query.mjs models [--codex <bin>] [--format routes|raw]");
    console.log(JSON.stringify(await queryModels(values.codex, { format: values.format }), null, 2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
