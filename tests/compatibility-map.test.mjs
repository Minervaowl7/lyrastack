import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import {
  buildCompatibilityMap,
  buildLock,
  listSkillFiles,
  renderReport,
  sha256,
  validateCompatibility,
} from "../scripts/generate-compatibility-report.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

test("every locked upstream path has one complete compatibility entry", async () => {
  const lock = JSON.parse(await fs.readFile(path.join(root, "upstream.lock.json"), "utf8"));
  const map = JSON.parse(await fs.readFile(path.join(root, "compatibility/pstack-map.json"), "utf8"));
  const skillFiles = await listSkillFiles(root);
  const result = validateCompatibility(lock, map, undefined, { skillFiles });
  assert.deepEqual(result.errors, []);
  assert.equal(map.entries.length, 643);
  assert.equal(new Set(map.entries.map((entry) => entry.upstreamPath)).size, 643);
  assert.equal(map.refreshDecisions.length, 102);
  assert.deepEqual(
    Object.fromEntries(["added", "changed", "deleted-or-renamed"].map((kind) => [kind, map.refreshDecisions.filter((entry) => entry.kind === kind).length])),
    { added: 89, changed: 13, "deleted-or-renamed": 0 },
  );
  for (const decision of map.refreshDecisions) {
    assert.ok(decision.disposition.length > 0);
    assert.ok(decision.rationale.length > 0);
  }
});

test("playbook reviews pair each scenario with its own expected outcome", async () => {
  const lock = JSON.parse(await fs.readFile(path.join(root, "upstream.lock.json"), "utf8"));
  const map = JSON.parse(await fs.readFile(path.join(root, "compatibility/pstack-map.json"), "utf8"));
  const books = map.entries.filter(entry => entry.upstreamPath.startsWith("skills/poteto-mode/playbooks/"));
  const report = renderReport(lock, map, validateCompatibility(lock, map));
  assert.equal(books.length, 22);
  for (const book of books) {
    assert.ok(book.scenario && report.includes(book.scenario), book.upstreamPath);
    assert.ok(report.includes(book.preservedInvariants[0]), book.upstreamPath);
  }
  delete books[0].scenario;
  books[1].preservedInvariants = books[2].preservedInvariants;
  const { errors } = validateCompatibility(lock, map);
  assert.ok(errors.some(error => error.includes(books[0].upstreamPath)));
  assert.ok(errors.some(error => error.includes(books[2].upstreamPath)));
});

test("every mapped Codex file exists and preserved artifacts match the locked hash", async () => {
  const map = JSON.parse(await fs.readFile(path.join(root, "compatibility/pstack-map.json"), "utf8"));
  for (const entry of map.entries) {
    if (entry.classification === "provenance-only") continue;
    const content = await fs.readFile(path.join(root, entry.derivedPath));
    if (entry.classification === "preserved") {
      assert.equal(sha256(content), entry.upstreamSha256, entry.derivedPath);
    }
  }
});

test("unlisted skill files block compatibility even inside adapted directories", () => {
  const { lock, map } = fixtureContract();
  const skillFiles = [
    "skills/setup-benny/SKILL.md",
    "skills/setup-benny/agents/openai.yaml",
    "skills/setup-benny/unlisted.txt",
    "skills/poteto-mode/references/worker-principles.md",
    "skills/poteto-mode/references/retired.md",
    "skills/unknown/agents/openai.yaml",
  ];
  const result = validateCompatibility(lock, map, undefined, { skillFiles });
  assert.deepEqual(result.errors, [
    "orphan skill file: skills/setup-benny/unlisted.txt",
    "orphan skill file: skills/poteto-mode/references/retired.md",
    "orphan skill file: skills/unknown/agents/openai.yaml",
  ]);
});

test("new upstream files block promotion until classified", () => {
  const fixture = fixtureContract();
  const result = validateCompatibility(fixture.lock, fixture.map, [
    fixture.lock.files[0],
    { path: "new.md", sha256: sha256("new\n"), bytes: 4 },
  ]);
  assert.match(result.errors.join("\n"), /upstream added requires an explicit compatibility disposition: new.md/);
});

test("refresh dispositions must be unique and match the candidate inventory", () => {
  const fixture = fixtureContract();
  const candidateHash = sha256("upstream v2\n");
  fixture.lock.files[0] = { path: "alpha.md", sha256: candidateHash, bytes: 12 };
  fixture.map.entries[0].upstreamSha256 = candidateHash;
  fixture.map.refresh = {
    fromFiles: [{ path: "alpha.md", sha256: sha256("upstream v1\n"), bytes: 12 }],
    deltaCounts: { added: 0, changed: 1, "deleted-or-renamed": 0 },
  };
  fixture.map.refreshDecisions = [{
    path: "alpha.md",
    kind: "changed",
    oldSha256: sha256("upstream v1\n"),
    newSha256: sha256("wrong\n"),
    disposition: "reviewed",
    rationale: "reviewed",
  }, {
    path: "alpha.md",
    kind: "changed",
    oldSha256: sha256("upstream v1\n"),
    newSha256: candidateHash,
    disposition: "reviewed",
    rationale: "reviewed",
  }];
  const result = validateCompatibility(fixture.lock, fixture.map, [{ path: "alpha.md", sha256: candidateHash, bytes: 12 }]);
  assert.match(result.errors.join("\n"), /duplicate refresh decision/);

  fixture.map.refreshDecisions = [{
    path: "alpha.md",
    kind: "changed",
    oldSha256: sha256("wrong old hash\n"),
    newSha256: sha256("wrong\n"),
    disposition: "reviewed",
    rationale: "reviewed",
  }];
  const mismatch = validateCompatibility(fixture.lock, fixture.map, [{ path: "alpha.md", sha256: candidateHash, bytes: 12 }]);
  assert.match(mismatch.errors.join("\n"), /stored refresh decision does not match source history/);
});

test("deleted or renamed upstream files require a reviewed disposition", () => {
  const fixture = fixtureContract();
  const blocked = validateCompatibility(fixture.lock, fixture.map, []);
  assert.match(blocked.errors.join("\n"), /deleted-or-renamed.*alpha.md/);

  fixture.map.entries[0].refreshDisposition = {
    upstreamSha256: null,
    disposition: "retained-as-codex-adaptation",
    rationale: "Codex still requires the derived behavior",
  };
  const reviewed = validateCompatibility(fixture.lock, fixture.map, []);
  assert.deepEqual(reviewed.errors, []);
  assert.equal(reviewed.deltas[0].review, "recorded");
});

test("changed upstream and derived paths are reported without modifying the derived tree", () => {
  const fixture = fixtureContract();
  const baseDerived = [{ path: "alpha.md", sha256: sha256("Codex v1\n"), bytes: 9 }];
  const currentDerived = [{ path: "alpha.md", sha256: sha256("Codex v2\n"), bytes: 9 }];
  const before = JSON.stringify(currentDerived);
  const candidate = [{ path: "alpha.md", sha256: sha256("upstream v2\n"), bytes: 12 }];
  const blocked = validateCompatibility(fixture.lock, fixture.map, candidate, {
    baseFiles: baseDerived,
    currentFiles: currentDerived,
  });
  const report = renderReport(fixture.lock, fixture.map, blocked);
  assert.match(report, /alpha\.md.*changed.*required/);
  assert.match(report, /alpha\.md.*alpha\.md.*changed.*review required/);
  assert.equal(JSON.stringify(currentDerived), before);

  fixture.map.entries[0].refreshDisposition = {
    upstreamSha256: candidate[0].sha256,
    disposition: "manual-three-way-review",
    rationale: "retain the Codex behavior while reviewing the upstream change",
  };
  assert.deepEqual(validateCompatibility(fixture.lock, fixture.map, candidate).errors, []);
});

function fixtureContract() {
  const files = [{ path: "alpha.md", sha256: sha256("upstream v1\n"), bytes: 12 }];
  const lock = buildLock(files, {
    repository: "https://example.test/upstream",
    subdirectory: "pstack",
    commit: "a".repeat(40),
    version: "1.0.0",
    retrievedAt: "2026-08-26",
  });
  return { lock, map: buildCompatibilityMap(lock) };
}
