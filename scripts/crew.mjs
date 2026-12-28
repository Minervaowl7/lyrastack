#!/usr/bin/env node

import { readFileSync, realpathSync, statSync } from "node:fs";

function request(input, cwd) {
  const { config, task } = input;
  if (
    Object.keys(input).some((key) => key !== "config" && key !== "task") ||
    typeof task !== "string" ||
    !task.trim()
  ) {
    throw new Error("Provide only config and a nonempty task");
  }
  if (config?.enabled !== true || config.hub_reachable !== true) {
    throw new Error("Crew requires an enabled session and a reachable hub");
  }

  const tiers = new Map([
    ["auto", config.default_tier],
    ["flash-only", "flash"],
    ["pro-only", "pro"],
  ]);
  const tier = tiers.get(config.tier_policy);
  if (tier !== "flash" && tier !== "pro") throw new Error("Unknown Crew tier or policy");
  const { provider, model } = config.bindings?.[tier] ?? {};
  if (
    ![provider, model].every((s) => typeof s === "string" && s.trim() && s.trim() === s) ||
    !Array.isArray(config.allowed_bindings) ||
    !config.allowed_bindings.some((pair) => pair?.provider === provider && pair.model === model)
  ) {
    throw new Error("Crew tier has no matching allowed binding");
  }
  return {
    name: "dsh_swarm_worker",
    arguments: {
      cwd,
      task,
      tier,
      permission: "read-only",
      allow_concurrent_cwd: true,
      wait: false,
      on_approval: "abort",
    },
  };
}

try {
  const [flag, repo, ...extra] = process.argv.slice(2);
  if (flag !== "--repo" || !repo || extra.length || !statSync(repo).isDirectory()) {
    throw new Error("Usage: node scripts/crew.mjs --repo <directory> with JSON on stdin");
  }
  const input = JSON.parse(readFileSync(0, "utf8").replace(/^\uFEFF/, ""));
  console.log(JSON.stringify(request(input, realpathSync(repo))));
} catch (error) {
  console.error(error instanceof SyntaxError ? "Invalid Crew input JSON" : error.message);
  process.exitCode = 1;
}
