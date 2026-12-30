import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { promises as fs } from "node:fs";
import { createServer } from "node:http";
import path from "node:path";
import { promisify } from "node:util";
import { invocation } from "../../scripts/provider-registry.mjs";

export async function exerciseTurns({ cwd, env, cli, installedRoot, userHome, codexHome }) {
  const calls = [];
  let omittedVerification = false;
  const server = createServer(async (request, response) => {
    if (request.method !== "POST" || !request.url.endsWith("/responses")) {
      response.writeHead(404).end();
      return;
    }
    const chunks = [];
    for await (const chunk of request) chunks.push(chunk);
    const body = JSON.parse(Buffer.concat(chunks));
    calls.push(body);
    const id = "resp_" + calls.length;
    const namespace = body.tools.find(t => t.tools?.some(tool => tool.name === "spawn_agent"));
    const last = body.input.at(-1);
    const waited = body.input.some(entry => entry.call_id === "call_2" && entry.type === "function_call_output");
    let item;
    if (calls.length === 1 && namespace) {
      item = {
        type: "function_call", id: "fc_1", call_id: "call_1", namespace: namespace.name, name: "spawn_agent",
        arguments: JSON.stringify({ agent_type: "lyrastack-poteto-agent", message: "Check fixture A. Reply OK." }),
      };
    } else if (last?.call_id === "call_1" && namespace) {
      item = {
        type: "function_call", id: "fc_2", call_id: "call_2", namespace: namespace.name, name: "wait_agent",
        arguments: JSON.stringify({ targets: [JSON.parse(last.output).agent_id], timeout_ms: 30000 }),
      };
    } else {
      let text = "Verification: fixture checked.";
      if (waited && !omittedVerification) {
        text = "Done.";
        omittedVerification = true;
      }
      if (body.text?.format?.type === "json_schema") text = '{"inputs":[2,5]}';
      item = { type: "message", id: "msg_" + calls.length, role: "assistant", status: "completed",
        content: [{ type: "output_text", text }] };
    }
    response.writeHead(200, { "Content-Type": "text/event-stream" });
    function send(type, data) {
      response.write("event: " + type + "\ndata: " + JSON.stringify({ type, ...data }) + "\n\n");
    }
    send("response.created", { response: { id, status: "in_progress" } });
    send("response.output_item.done", { output_index: 0, item });
    send("response.completed", { response: { id, status: "completed", output: [item] } });
    response.end();
  });
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  try {
    const agents = path.join(codexHome, "agents");
    await fs.mkdir(agents, { recursive: true });
    await fs.writeFile(path.join(agents, "lyrastack-poteto-agent.toml"), [
      'name = "lyrastack-poteto-agent"',
      'description = "Isolated test agent"',
      'developer_instructions = "Read-only fixture."',
    ].join("\n"));
    const config = path.join(codexHome, "config.toml");
    const settings = await fs.readFile(config, "utf8");
    await fs.writeFile(config, [
      'model_provider = "fixture"',
      'model = "gpt-5.4"',
      '[model_providers.fixture]',
      'name = "Fixture"',
      'base_url = "http://127.0.0.1:' + server.address().port + '/v1"',
      'wire_api = "responses"',
      'request_max_retries = 0',
      'stream_max_retries = 0',
      settings,
    ].join("\n"));
    await fs.writeFile(path.join(userHome, ".lyrastack/config.json"), '{"version":1,"roles":{},"require_verification":true}');
    let thread;
    async function turn(prompt, schema = false) {
      const args = [
        "exec", "--disable", "remote_plugin", "--disable", "plugin_discovery_prefetch",
        "--skip-git-repo-check", "--sandbox", "read-only", "--json",
        ...(schema ? ["--output-schema", path.join(installedRoot, "scripts/panel-answer.schema.json")] : []),
        ...(thread ? ["resume", thread] : []), prompt,
      ];
      const result = promisify(execFile)(...invocation(cli, args, {
        cwd, env: { ...env, USERPROFILE: userHome }, timeout: 60000, windowsHide: true,
      }));
      result.child.stdin.end();
      const { stdout } = await result;
      const events = stdout.trim().split("\n").map(line => JSON.parse(line));
      const current = events.find(e => e.type === "thread.started").thread_id;
      thread ??= current;
      assert.equal(thread, current);
      assert.equal(events.at(-1).type, "turn.completed");
      return events.filter(e => e.type === "item.completed").map(e => e.item);
    }
    const text = entry => entry.content?.[0]?.text ?? "";
    const first = await turn("$lyrastack:poteto-mode Delegate one fixture check.");
    assert.ok(calls[0].input.some(entry => text(entry).includes("<name>lyrastack:poteto-mode</name>")));
    assert.ok(calls[0].input.some(entry => entry.role === "developer" && text(entry).startsWith("Poteto sticky receipt:")));
    assert.ok(first.some(item => item.tool === "spawn_agent" && item.status === "completed"));
    assert.ok(calls.some(call => call.input.some(entry => text(entry).startsWith("# Poteto agent prompt"))));
    assert.ok(first.some(item => item.type === "hook_prompt"));
    await turn("Continue fixture B");
    assert.ok(text(calls.at(-1).input.at(-1)).startsWith("Poteto Mode is active for this session."));
    await turn("disable $poteto-mode");
    assert.equal(text(calls.at(-1).input.at(-1)), "disable $poteto-mode");
    const final = await turn("Check fixture C", true);
    assert.equal(text(calls.at(-1).input.at(-1)), "Check fixture C");
    assert.deepEqual(JSON.parse(final.at(-1).text), { inputs: [2, 5] });
  } finally {
    server.close();
  }
}
