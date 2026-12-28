import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { checkCrew } from "../scripts/crew-check.mjs";

function fixture(t, scenario) {
  const repo = mkdtempSync(path.join(tmpdir(), "crew mock "));
  t.after(() => rmSync(repo, { recursive: true, force: true, maxRetries: 4 }));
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
    const watcher=path.resolve("scripts/dsh-watch.mjs");
    const flash={provider:"system",model:"flash-test"};
    for await (const line of createInterface({input:process.stdin})){
      const {method,id,params}=JSON.parse(line);
      if(!id) continue;
      const reply=result=>console.log(JSON.stringify({jsonrpc:"2.0",id,result}));
      if(method==="initialize"){reply({});continue;}
      const {name,arguments:args}=params;
      const answer=obj=>reply({content:[{type:"text",text:JSON.stringify(obj)}]});
      appendFileSync("events",JSON.stringify(params)+"\n");
      if(name==="dsh_worker_config"){
        if(mode==="timeout")continue;
        answer({enabled:true,max_permission:process.env.DSH_CREW_MAX_PERMISSION,
          default_tier:"flash",tier_policy:"auto",allowed_bindings:[flash],bindings:{flash},
          hub_url:"http://127.0.0.1:29999",hub_reachable:mode==="warm" || existsSync("online"),
          hub_auto_start:mode!=="disabled",hub_target:args.hub_target??(mode==="desktop"?"desktop":"auto"),
          active_hub_kind:"desktop"});
      } else if(name==="dsh_swarm_worker"){
        const cmd='node "' + watcher + '" --job '+job+' --mode any --coalesce 0 --deadline 0 --hub-url '+hub;
        answer({ok:true,id:job,job_ids:[job],hub_url:hub,hub_target:existsSync("online")?"desktop":"web-managed",
          watch_cmd:mode==="unsafe"?cmd+" --job extra":cmd});
      } else if(name==="dsh_worker_result" && args.job_id===job && existsSync("watch")){
        answer({id:job,status:"done",permission:"read-only",model:"flash-runtime",effort:"high",result:"ok"});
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
    [{}, { hub_target: "desktop" }],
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
  assert.equal(events(options.repo).filter((call) => call.name === "dsh_swarm_worker").length, 1);
});
test("a disabled auto-start cannot launch Desktop", async (t) => {
  const options = fixture(t, "disabled");
  await assert.rejects(
    checkCrew({ ...options, desktopOnly: true, startDesktop: () => assert.fail("unexpected launch") }),
    { code: "CREW_DESKTOP_OFFLINE" },
  );
});

test("invalid watcher and an unresponsive server fail without additional dispatches", async (t) => {
  const bad = fixture(t, "unsafe");
  await assert.rejects(checkCrew(bad), { code: "CREW_BAD_WATCHER" });
  assert.equal(events(bad.repo).length, 2);
  assert.equal(existsSync(path.join(bad.repo, "watch")), false);
  await assert.rejects(checkCrew({ ...fixture(t, "timeout"), timeoutMs: 250 }), { code: "CREW_TIMEOUT" });
});
