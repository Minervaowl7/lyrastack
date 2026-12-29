import assert from "node:assert/strict";
import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import test from "node:test";

import { listSkillFiles } from "../scripts/generate-compatibility-report.mjs";

const root = path.resolve(import.meta.dirname, "..");
const limits = JSON.parse(await readFile(new URL("./size-baseline.json", import.meta.url), "utf8"));

test("skill Markdown stays within the total byte budget", async () => {
  let total = 0;
  for (const file of await listSkillFiles(root)) {
    if (file.endsWith(".md")) total += (await stat(path.join(root, file))).size;
  }
  assert.ok(total <= limits.maxTotalMarkdownBytes, `skills Markdown: ${total} > ${limits.maxTotalMarkdownBytes} bytes`);
});

for (const [file, limit] of Object.entries(limits.maxFileBytes)) {
  test(`${file} stays within its byte budget`, async () => {
    const { size } = await stat(path.join(root, file));
    assert.ok(size <= limit, `${file}: ${size} > ${limit} bytes`);
  });
}
