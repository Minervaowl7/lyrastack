import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { checkCrew } from "../scripts/crew-check.mjs";

function fixture(t, scenario) {
  const root = mkdtempSync(path.join(tmpdir(), "crew mock "));
  t.after(() => rmSync(root, { recursive: true, force: true, maxRetries: 4 }));
  const repo = path.join(root, "dsh-crew-x");
  mkdirSync(repo);
  mkdirSync(path.join(repo, "scripts"));
  mkdirSync(path.join(repo, "lib"));
  const server = path.join(repo, "lib", "server.mjs");
  const watcher = path.join(repo, "scripts", "dsh-watch.mjs");
  writeFileSync(
    watcher,
    'import {writeFileSync} from "node:fs";writeFileSync("watch",JSON.stringify(process.argv.slice(2)));',
  );
  writeFileSync(
    server,
    String.raw`
    import { createInterface } from "node:readline";
    import { appendFileSync,existsSync } from "node:fs";
    import path from "node:path";
    const mode=process.argv[2]??${JSON.stringify(scenario)};
    const job="hub-1-aaaa";
    const hub="http://127.0.0.1:31234";
    const watcher=path.resolve(import.meta.dirname,"../scripts/dsh-watch.mjs");
    const flash={provider:"system",model:"flash-test"};
    for await (const line of createInterface({input:process.stdin})){
      const {method,id,params}=JSON.parse(line);
      if(!id) continue;
      const reply=result=>console.log(JSON.stringify({jsonrpc:"2.0",id,result}));
      if(method==="initialize"){reply({});continue;}
      const {name,arguments:args}=params;
      const answer=obj=>reply({content:[{type:"text",text:JSON.stringify(obj)}]});
      const desktopOnline=mode==="panel" || existsSync("online");
      appendFileSync("events",JSON.stringify(params)+"\n");
      if(name==="dsh_worker_config"){
        if(mode==="timeout")continue;
        if(mode==="restore-error" && args.hub_target==="auto"){reply({isError:true});continue;}
        answer({enabled:true,max_permission:mode==="bad-config"?"workspace-write":process.env.DSH_CREW_MAX_PERMISSION,
          default_tier:"flash",tier_policy:"auto",allowed_bindings:[flash],bindings:{flash},
          hub_url:"http://127.0.0.1:29999",hub_reachable:mode==="warm" || desktopOnline,
          hub_auto_start:mode!=="disabled",hub_target:args.hub_target??(mode==="desktop"?"desktop":"auto"),
          active_hub_kind:"desktop"});
      } else if(name==="dsh_swarm_worker"){
        const cmd='node "' + watcher + '" --job '+job+' --mode any --coalesce 0 --deadline 0 --hub-url '+hub;
        const commands={
          windows:cmd.replace("node",'"C:\\Program Files\\nodejs\\node.exe"').replace(watcher,watcher.replaceAll("/","\\")),
          posix:cmd.replace("node", "'/opt/Node JS/node'").replace(watcher,watcher.replaceAll("\\","/")).replace("any","'any'"),
          relative:cmd.replace(watcher,"./scripts/../scripts/dsh-watch.mjs"),
          unsafe:cmd+" --job extra",
          wrongPath:cmd.replace(watcher,watcher+".bak"),
          wrongJob:cmd.replace(job,job+"1"),
          wrongHub:cmd.replace("31234","31235"),
          wrongNode:cmd.replace("node","./node"),
          unclosed:cmd.replace('" --job',' --job'),
          emptyExtra:cmd+' ""',
        };
        answer({ok:true,id:job,job_ids:[job],hub_url:hub,hub_target:desktopOnline?"desktop":"web-managed",
          watch_cmd:commands[mode]??cmd});
      } else if(name==="dsh_worker_result" && args.job_id===job && existsSync("watch")){
        answer({id:job,status:"done",permission:mode==="bad-result"?"workspace-write":"read-only",
          model:mode==="panel"?flash.model:"flash-runtime",effort:"high",result:mode==="panel"?"[2,5]":"ok"});
      } else reply({isError:true});
    }
`,
  );
  return { server, repo, prompt: "acceptance", timeoutMs: 5000 };
}
const events = (repo) =>
  readFileSync(path.join(repo, "events"), "utf8")
    .trim()
    .split("\n")
    .map((s) => JSON.parse(s));

function panel(t) {
  const { repo, server } = fixture(t, "panel");
  mkdirSync(path.join(repo, ".lyrastack"));
  writeFileSync(path.join(repo, ".lyrastack/config.json"), JSON.stringify({
    version: 1, roles: { "interrogate reviewers": ["dsh-crew-x"] },
  }));
  const host = path.join(repo, "host.mjs");
  writeFileSync(host, "#!/usr/bin/env node\nconsole.log(process.env.REGISTRATION);\n", { mode: 0o755 });
  const bin = process.platform === "win32" ? path.join(repo, "host.cmd") : host;
  if (bin !== host) writeFileSync(bin, 'node "%~dp0host.mjs" %*');
  const script = path.resolve(import.meta.dirname, "../scripts/check-panel.mjs");
  return (overrides, enabled = true) => {
    const transport = { type: "stdio", command: "node", args: [server], ...overrides };
    const result = spawnSync(process.execPath, [script, "--only", "dsh-crew-x", "--live", "--codex", bin], {
      cwd: repo, encoding: "utf8",
      env: { ...process.env, HOME: repo, USERPROFILE: repo, DSH_CREW_MAX_PERMISSION: "workspace-write",
        REGISTRATION: JSON.stringify({ enabled, transport }) },
    });
    assert.ok(result.stdout, result.stderr);
    return JSON.parse(result.stdout).results[0];
  };
}

test("live Crew probe forces read-only regardless of the shared registration permission", (t) => {
  const run = panel(t);
  for (const env of [undefined, { DSH_CREW_MAX_PERMISSION: "workspace-write" }]) {
    const row = run({ env });
    assert.equal(row.status, "ok", row.code);
    assert.equal(row.hubAfter, "desktop");
  }
});

test("live Crew probe requires an enabled stdio Node registration with one absolute server path", (t) => {
  const run = panel(t);
  const env = { DSH_CREW_MAX_PERMISSION: "read-only" };
  assert.equal(run({ env }, "false").code, "CREW_REGISTRATION");
  for (const invalid of [{ type: "http" }, { command: "sh" }, { args: [null] },
    { args: ["./dsh-crew-x/lib/server.mjs"] }, { args: [process.execPath] }]) {
    assert.equal(run({ env, ...invalid }).code, "CREW_REGISTRATION");
  }
});

test("desktop checks refuse writable configurations and job results", async (t) => {
  for (const [mode, code] of [["bad-config", "CREW_DESKTOP_DISABLED"], ["bad-result", "CREW_NO_RESULT"]]) {
    const options = fixture(t, mode);
    writeFileSync(path.join(options.repo, "online"), "yes");
    await assert.rejects(checkCrew({ ...options, desktopOnly: true }), { code });
    if (mode === "bad-config") assert.deepEqual(events(options.repo).map((c) => c.name), ["dsh_worker_config"]);
  }
});

test("managed cold start keeps session changes local, pins the accepted hub and reports runtime evidence", async (t) => {
  const options = fixture(t, "cold");
  const result = await checkCrew(options);
  assert.deepEqual(result, {
    answer: "ok",
    model: "flash-test",
    reportedModel: "flash-runtime",
    effort: "high",
    hubBefore: "offline",
    hubAfter: "web-managed",
  });
  const calls = events(options.repo);
  assert.deepEqual(
    calls.map((c) => c.name),
    ["dsh_worker_config", "dsh_swarm_worker", "dsh_worker_result"],
  );
  assert.deepEqual(calls[0].arguments, {});
  assert.equal(calls[1].arguments.permission, "read-only");
  assert.equal(calls[1].arguments.wait, false);
  assert.equal(JSON.parse(readFileSync(path.join(options.repo, "watch"))).at(-1), "http://127.0.0.1:31234");
});

test("normal check does not change the target and follows the hub that accepted the job", async (t) => {
  const options = fixture(t, "warm");
  const result = await checkCrew(options);
  assert.equal(result.hubBefore, "desktop");
  assert.equal(result.hubAfter, "web-managed");
  assert.equal(events(options.repo).length, 3);
});

test("desktop check refuses offline desktop without starting any other hub", async (t) => {
  const options = fixture(t, "cold");
  await assert.rejects(checkCrew({ ...options, desktopOnly: true }), { code: "CREW_DESKTOP_OFFLINE" });
  assert.deepEqual(
    events(options.repo).map((c) => c.arguments),
    [{}, { hub_target: "desktop" }, { hub_target: "auto" }],
  );
});

test("an authorized desktop cold start waits for discovery and dispatches just once", async (t) => {
  const options = fixture(t, "cold");
  let launches = 0;
  const result = await checkCrew({
    ...options,
    desktopOnly: true,
    startDesktop: () => {
      launches++;
      writeFileSync(path.join(options.repo, "online"), "yes");
    },
  });
  assert.equal(launches, 1);
  assert.equal(result.hubBefore, "offline");
  assert.equal(result.hubAfter, "desktop");
  assert.deepEqual(events(options.repo).at(-1).arguments, { hub_target: "auto" });
  assert.equal(events(options.repo).filter((call) => call.name === "dsh_swarm_worker").length, 1);
});
test("a disabled auto-start cannot launch Desktop", async (t) => {
  const options = fixture(t, "disabled");
  await assert.rejects(
    checkCrew({ ...options, desktopOnly: true, startDesktop: () => assert.fail("unexpected launch") }),
    { code: "CREW_DESKTOP_OFFLINE" },
  );
});

test("desktop checks leave an existing desktop target alone and tolerate restoration errors", async (t) => {
  for (const mode of ["desktop", "restore-error"]) {
    const options = fixture(t, mode);
    writeFileSync(path.join(options.repo, "online"), "yes");
    assert.equal((await checkCrew({ ...options, desktopOnly: true })).answer, "ok");
    const configs = events(options.repo).filter((call) => call.name === "dsh_worker_config");
    assert.deepEqual(
      configs.map((call) => call.arguments),
      mode === "desktop" ? [{}] : [{}, { hub_target: "desktop" }, { hub_target: "auto" }],
    );
  }
});

test("quoted Windows and POSIX Node paths run only the local watcher with the accepted job", async (t) => {
  for (const mode of ["windows", "posix", "relative"]) {
    const options = fixture(t, mode);
    assert.equal((await checkCrew(options)).answer, "ok");
    assert.deepEqual(JSON.parse(readFileSync(path.join(options.repo, "watch"))), [
      "--job", "hub-1-aaaa", "--mode", "any", "--coalesce", "0", "--deadline", "0", "--hub-url", "http://127.0.0.1:31234",
    ]);
  }
});

test("watcher mismatches never run and restore the original target", async (t) => {
  for (const mode of ["unsafe", "wrongPath", "wrongJob", "wrongHub", "wrongNode", "unclosed", "emptyExtra"]) {
    const bad = fixture(t, mode);
    writeFileSync(path.join(bad.repo, "online"), "yes");
    await assert.rejects(checkCrew({ ...bad, desktopOnly: true }), { code: "CREW_BAD_WATCHER" }, mode);
    assert.deepEqual(events(bad.repo).at(-1).arguments, { hub_target: "auto" });
    assert.equal(existsSync(path.join(bad.repo, "watch")), false);
  }
});

test("an unresponsive server times out", async (t) => {
  await assert.rejects(checkCrew({ ...fixture(t, "timeout"), timeoutMs: 250 }), { code: "CREW_TIMEOUT" });
});
