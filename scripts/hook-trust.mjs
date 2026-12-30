import path from "node:path";

const events = ["sessionStart", "stop", "sessionEnd", "userPromptSubmit", "subagentStart"];
const pluginId = "lyrastack@lyrastack-local";

function samePath(value, expected) {
  return typeof value === "string" && path.isAbsolute(value) &&
    path.relative(path.toNamespacedPath(expected), path.toNamespacedPath(value)) === "";
}

export function inspectHookTrust(result, { projectRoot, pluginRoot }) {
  const entry = result?.data?.[0];
  if (!Array.isArray(result?.data) || result.data.length !== 1 || !samePath(entry?.cwd, projectRoot) ||
      !Array.isArray(entry.errors) || entry.errors.length || !Array.isArray(entry.hooks)) {
    return { status: "error", detail: "hooks/list failed for this project. Check hook loading in /hooks." };
  }

  const hooks = entry.hooks.filter(hook => hook?.pluginId === pluginId);
  const expected = path.resolve(pluginRoot, "hooks/hooks.json");
  const issues = [];
  for (const event of events) {
    const matches = hooks.filter(hook => hook.eventName === event);
    const [hook] = matches;
    if (!hook) issues.push(event + " missing");
    else if (matches.length > 1) issues.push(event + " duplicated");
    else if (hook.source !== "plugin" || !samePath(hook.sourcePath, expected)) issues.push(event + " wrong source");
    else if (hook.enabled !== true) issues.push(event + " disabled");
    else if (hook.trustStatus !== "trusted") {
      const status = ["modified", "untrusted", "managed"].includes(hook.trustStatus) ? hook.trustStatus : "unknown";
      issues.push(event + " " + status);
    }
  }
  if (hooks.some(hook => !events.includes(hook.eventName))) issues.push("unexpected hook");
  if (issues.length) {
    return { status: "error", detail: issues.join(", ") +
      ". Review " + pluginId + " in /hooks. Verify the installed source and commands before enabling or trusting hooks." };
  }
  return { status: "ok", detail: "All five " + pluginId + " hooks are enabled and trusted." };
}
