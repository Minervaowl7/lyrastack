if (!["kimi-code", "kimi-code-k3.2-flash-max"].includes(process.argv[2]) || !process.argv.includes("--execute")) {
  console.error("expected a Kimi route and --execute");
  process.exitCode = 1;
} else {
  await import("./panel-cli.mjs");
}
