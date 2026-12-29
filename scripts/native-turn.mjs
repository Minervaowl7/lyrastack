export function nativeTurn(stdout) {
  const invalid = () => Object.assign(new Error("Incomplete or ambiguous turn"), { code: "NATIVE_FAILED" });
  const items = [];
  const pending = new Set();
  let started = false;
  let completed;
  for (const line of stdout.split(/\r?\n/)) {
    if (!line.trimStart().startsWith("{")) continue;
    let event;
    try {
      event = JSON.parse(line);
    } catch {
      continue;
    }
    if (event.type === "turn.failed" || (completed && /^(turn|item)\./.test(event.type))) throw invalid();
    if (event.type === "turn.started") {
      if (started || items.length) throw invalid();
      started = true;
    }
    if (event.type === "item.started") {
      if (!event.item?.id || pending.has(event.item.id)) throw invalid();
      pending.add(event.item.id);
    }
    if (event.type === "item.completed" && event.item) {
      pending.delete(event.item.id);
      items.push(event.item);
    }
    if (event.type === "turn.completed") completed = event;
  }
  const answer = items.findLast(item => item.type === "agent_message")?.text;
  if (pending.size || !completed || typeof answer !== "string" || !answer.trim()) throw invalid();
  return { answer, reportedModel: completed.model ?? null, usage: completed.usage, items };
}
