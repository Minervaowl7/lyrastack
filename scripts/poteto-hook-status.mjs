#!/usr/bin/env node

import { isEntrypoint, readSession } from "../hooks/scripts/poteto-mode-state.mjs";

export async function hookStatus(options) {
  const { receipt, reason } = await readSession(options);
  if (!receipt) return { status: "current-turn-only", reason };
  return { status: "active", reason: "trusted-hook-receipt-present", lastHookAt: receipt.lastHookAt };
}

function parseArgs(argv) {
  const values = {};
  for (let index = 0; index < argv.length; index += 2) {
    const name = argv[index];
    if (!["--plugin-data", "--session-id", "--cwd"].includes(name) || argv[index + 1] === undefined) return null;
    values[name.slice(2).replaceAll("-", "_")] = argv[index + 1];
  }
  return values;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const result = args
    ? await hookStatus({ pluginData: args.plugin_data ?? process.env.PLUGIN_DATA, sessionId: args.session_id, cwd: args.cwd ?? process.cwd() })
    : { status: "current-turn-only", reason: "invalid-arguments" };
  process.stdout.write(`${JSON.stringify(result)}\n`);
  if (result.status !== "active") process.exitCode = 2;
}

if (isEntrypoint(import.meta.url)) {
  main().catch((error) => {
    process.stderr.write(`${error.message}\n`);
    process.exitCode = 1;
  });
}
