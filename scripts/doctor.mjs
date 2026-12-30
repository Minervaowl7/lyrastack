import { existsSync, readdirSync, readFileSync, realpathSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { inspectHookTrust } from "./hook-trust.mjs";
import { hostQuery } from "./host-query.mjs";
import { resolveBinary } from "./provider-registry.mjs";
import { readWorkflowLayer } from "./routes.mjs";
import { probeBunCapability, validatePlugin } from "./validate-plugin.mjs";

function containsDependencies(dir) {
  return readdirSync(dir, { withFileTypes: true }).some((entry) =>
    entry.name === "node_modules" || (entry.isDirectory() && entry.name !== ".git" &&
      containsDependencies(path.join(dir, entry.name))));
}

function crewStatus(home) {
  try {
    const text = readFileSync(path.join(home, ".codex/config.toml"), "utf8");
    const section = text.split(/^\s*(?=\[)/m).find((s) =>
      /^\[\s*mcp_servers\s*\.\s*(?:dsh-crew|"dsh-crew"|'dsh-crew')\s*\]/.test(s.trimStart()));
    if (!section) return "not registered";
    return /^\s*enabled\s*=\s*false\b/m.test(section) ? "disabled" : "registered";
  } catch (error) {
    return error.code === "ENOENT" ? "not registered" : "unreadable";
  }
}

export async function runDoctor({
  projectRoot = process.cwd(), pluginRoot = path.resolve(import.meta.dirname, ".."),
  nodeVersion = process.versions.node,
  hooks = false, codex = process.env.CODEX_APP_RUNTIME_CLI_PATH || "codex",
  userHome = hooks ? process.env.HOME || process.env.USERPROFILE || homedir() : homedir(),
} = {}) {
  const checks = [];
  const add = (name, status, detail) => checks.push({ name, status, detail });
  const [major, minor] = nodeVersion.split(".").map(Number);
  const supported = major > 22 || (major === 22 && minor >= 18);
  add("node", supported ? "ok" : "error", nodeVersion + " (requires >=22.18)");
  const bun = await probeBunCapability();
  add("bun", bun.status === "available" ? "ok" : "warning", bun.detail);
  for (const name of ["codex", "kimi", "agy"]) {
    try {
      const binary = resolveBinary(name);
      add(name, binary ? "ok" : "warning", binary?.resolvedPath ?? "not found on PATH");
    } catch {
      add(name, "warning", "cannot inspect launcher");
    }
  }
  const crew = crewStatus(userHome);
  add("dsh-crew", crew === "registered" ? "ok" : "warning", crew);
  try {
    const { errors } = await validatePlugin(pluginRoot, { probeBun: false });
    add("plugin", errors.length ? "error" : "ok", errors.join(", ") || "manifest, hooks and skills valid");
  } catch (error) {
    add("plugin", "error", error.code ?? "invalid plugin metadata");
  }

  function inspect(root, scope, providers) {
    const file = path.join(root, ".lyrastack/config.json");
    const name = scope + " config";
    try {
      const layer = readWorkflowLayer(root, scope, providers);
      if (!existsSync(file)) {
        add(name, scope === "user" ? "warning" : "ok", scope === "user"
          ? "missing, run $lyrastack:setup-pstack to configure roles" : "no project overrides");
      } else {
        add(name, "ok", file);
      }
      for (const warning of layer.warnings) add(name, "warning", warning);
      return layer;
    } catch (error) {
      add(name, "error", file + " " + (error instanceof SyntaxError ? "invalid JSON" : error.message));
    }
  }
  const user = inspect(userHome, "user");
  const project = inspect(projectRoot, "project", user?.providers);
  if (project?.session_hook !== undefined) add("project config", "warning", "session_hook uses user settings only");
  const disabled = user?.session_hook === false;
  if (hooks && disabled) {
    add("session_hook", "error", "disabled in user settings. Review session_hook before checking /hooks.");
  } else {
    add("session_hook", user ? "ok" : "warning", !user ? "unknown" : disabled ? "disabled" : "enabled");
  }
  if (hooks) {
    const cwd = path.resolve(projectRoot);
    try {
      const result = await hostQuery(codex, { cwd }, "hooks/list", { cwds: [cwd] });
      const { status, detail } = inspectHookTrust(result, { projectRoot: cwd, pluginRoot });
      add("hooks", status, detail);
    } catch {
      add("hooks", "error", "hooks/list failed. Check the Codex executable with --codex and inspect /hooks.");
    }
  }
  if (/(?:^|\/)\.codex\/plugins\/cache(?:\/|$)/i.test(path.resolve(pluginRoot).replaceAll("\\", "/"))) {
    try {
      const present = containsDependencies(pluginRoot);
      add("plugin cache", present ? "warning" : "ok", present ? "node_modules found in plugin cache" : "clean");
    } catch {
      add("plugin cache", "warning", "cannot inspect cache");
    }
  }
  return { checks, exitCode: checks.some((check) => check.status === "error") ? 1 : 0 };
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
    const { values } = parseArgs({ options: {
      "project-root": { type: "string" }, "user-home": { type: "string" },
      "plugin-root": { type: "string" }, json: { type: "boolean" },
      hooks: { type: "boolean" }, codex: { type: "string" },
    } });
    const report = await runDoctor({
      projectRoot: values["project-root"], userHome: values["user-home"], pluginRoot: values["plugin-root"],
      hooks: values.hooks, codex: values.codex,
    });
    if (values.json) console.log(JSON.stringify(report));
    else for (const { name, status, detail } of report.checks) console.log("[" + status + "] " + name + ": " + detail);
    process.exitCode = report.exitCode;
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
