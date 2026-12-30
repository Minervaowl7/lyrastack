import { spawnSync } from "node:child_process";
import { readdirSync } from "node:fs";
import { join, resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const smoke = "installed-plugin-smoke.test.mjs";

function discover(cwd, directory, suffix) {
  const files = readdirSync(join(cwd, directory), { withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith(suffix) && entry.name !== smoke)
    .map((entry) => join(directory, entry.name))
    .sort();
  if (!files.length) throw new Error(`No ${suffix} files in ${directory}`);
  return files;
}

function run(cwd, args, env = process.env) {
  const result = spawnSync(process.execPath, args, { cwd, env, stdio: "inherit" });
  if (result.error) throw result.error;
  process.exitCode = result.status ?? 1;
}

switch (process.argv[2]) {
  case "offline":
    run(root, ["--test", ...discover(root, "tests", ".test.mjs")]);
    break;
  case "runtime":
  case "installed":
    run(root, ["--test", join("tests", smoke)], {
      ...process.env, PSTACK_RUN_INSTALLED_SMOKE: "1", LYRASTACK_TEST_TURNS: process.argv[2] === "runtime" ? "1" : "0",
    });
    break;
  case "statechart": {
    const cwd = join(root, "skills/statechart/scripts");
    const args = ["--disable-warning=ExperimentalWarning", "--test"];
    if (process.platform === "win32") {
      console.warn("Skipping Lean SIGINT/SIGTERM cleanup tests: they require POSIX process groups.");
      args.push("--test-skip-pattern=^lean CLI cleans up child group and writes nothing on SIG(INT|TERM) ");
    }
    run(cwd, [...args, ...discover(cwd, "test", ".test.ts")]);
    break;
  }
  default:
    console.error("Usage: node scripts/run-tests.mjs offline|installed|runtime|statechart");
    process.exitCode = 2;
}
