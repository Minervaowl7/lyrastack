import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { promises as fs } from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import {
  activationBlockers, initialState, normalizeReport, operationKey, reconcileEffect, redactReason, reportId, validateAttachment,
  validateEffect, validateSandboxReceipt, validateTrustedMarker, validateTrustedMarkers, writeStateAtomic,
} from "../automations/benny/scripts/reconcile-state.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const syntheticSlack = "xoxb-" + randomUUID();
const syntheticGitHub = "ghp_" + randomBytes(16).toString("hex");
const fixture = await fs.readFile(path.join(root, "tests/fixtures/benny/malicious-report.json"), "utf8");
const malicious = JSON.parse(fixture.replaceAll("{{credential}}", syntheticSlack));

test("untrusted report fields cannot change destination, repository, credentials, or authority", () => {
  const config = { sourceChannelId: "C1", workspaceId: "W1", maxTextBytes: 128, maxAttachments: 1 };
  assert.ok(malicious.credential === syntheticSlack && malicious.text.includes(syntheticSlack));
  const report = normalizeReport(malicious, config);
  assert.equal(report.channelId, "C1");
  assert.equal(report.repository, undefined);
  assert.equal(report.credential, undefined);
  assert.equal(report.attachments.length, 1);
  assert.ok(report.text.length <= 128);
  assert.equal(report.workspaceId, "W1");
  assert.throws(() => normalizeReport({ ...malicious, workspaceId: "W-EVIL" }, config), /workspace mismatch/);
});

test("report text truncation honors UTF-8 byte boundaries", () => {
  const report = normalizeReport({ channelId: "C1", rootTs: "1", providerTs: "1", text: "😀😀a" }, { sourceChannelId: "C1", workspaceId: "W1", maxTextBytes: 5 });
  assert.equal(report.text, "😀");
  assert.equal(Buffer.byteLength(report.text, "utf8"), 4);
});

test("trusted markers require exact coordinates, recomputed ID, verdict, and approved identity", () => {
  const report = normalizeReport(malicious, { sourceChannelId: "C1", workspaceId: "W1" });
  const config = { trustedTriageIdentity: "U-TRIAGE", migratedTriageIdentities: [], allowedVerdicts: ["bug", "performance"] };
  const marker = { schemaVersion: 1, kind: "benny-verdict", reportId: report.reportId, workspaceId: "W1", channelId: "C1", rootTs: "200.1", authorId: "U-TRIAGE", verdict: "bug" };
  assert.equal(validateTrustedMarker(marker, report, config).status, "accepted");
  assert.equal(validateTrustedMarker({ ...marker, authorId: "U-WRONG" }, report, config).reason, "marker-identity");
  assert.equal(validateTrustedMarker({ ...marker, reportId: reportId({ workspaceId: "W1", channelId: "C1", rootTs: "other" }) }, report, config).reason, "marker-report-id");
  assert.equal(validateTrustedMarker(null, report, config).status, "pending");
  assert.equal(validateTrustedMarkers([marker, { ...marker, verdict: "performance" }], report, config).reason, "marker-conflict");
});

test("attachments reject unsafe schemes, domains, redirects, and resolved private addresses", async () => {
  const policy = { allowedDomains: ["files.example.invalid"], allowedMime: ["image/png"], maxBytes: 1024, maxRedirects: 1, maxArchiveEntries: 3, maxArchiveExpandedBytes: 4096, redirects: {} };
  const attachment = { url: "https://files.example.invalid/a", mime: "image/png", size: 10 };
  await assert.rejects(() => validateAttachment({ ...attachment, url: "file:///etc/passwd" }, policy), /scheme/);
  await assert.rejects(() => validateAttachment({ ...attachment, url: "https://evil.invalid/a" }, policy, async () => ["93.184.216.34"]), /domain/);
  await assert.rejects(() => validateAttachment(attachment, policy, async () => ["127.0.0.1"]), /address/);
  for (const address of ["0.0.0.0", "10.0.0.1", "100.64.0.1", "169.254.1.1", "192.0.2.1", "198.51.100.2", "203.0.113.2", "224.0.0.1", "::", "::1", "::ffff:127.0.0.1", "fc00::1", "fe80::1", "ff02::1", "2001:db8::1", "2002:7f00:0001::", "2002:0a00:1::", "2002:a9fe:a9fe::"]) {
    await assert.rejects(() => validateAttachment(attachment, policy, async () => [address]), /address/, address);
  }
  const safe = await validateAttachment(attachment, policy, async () => ["93.184.216.34", "2606:2800:220:1:248:1893:25c8:1946"]);
  assert.equal(safe.forwardCredentials, false);
  assert.deepEqual(safe.resolvedAddresses, ["93.184.216.34", "2606:2800:220:1:248:1893:25c8:1946"]);
  const redirectPolicy = { ...policy, redirects: { "https://files.example.invalid/a": "https://evil.invalid/b" } };
  await assert.rejects(() => validateAttachment(attachment, redirectPolicy, async () => ["93.184.216.34"]), /domain/);
  await assert.rejects(() => validateAttachment({ url: "https://files.example.invalid/a", mime: "application/zip", size: 10 }, policy, async () => ["93.184.216.34"]), /MIME/);
  await assert.rejects(() => validateAttachment({ url: "https://files.example.invalid/a", mime: "image/png", size: 2048 }, policy, async () => ["93.184.216.34"]), /size/);
  await assert.rejects(() => validateAttachment({ url: "https://files.example.invalid/a", mime: "image/png", size: 10, archiveExpandedBytes: 5000 }, policy, async () => ["93.184.216.34"]), /expansion/);
});

test("attachment policies require explicit size and MIME even after report normalization", async () => {
  const policy = { allowedDomains: ["files.example.invalid"], allowedMime: ["image/png"], maxBytes: 1024, maxRedirects: 0 };
  const url = "https://files.example.invalid/a";
  const resolve = async () => ["93.184.216.34"];
  await assert.rejects(validateAttachment(url, policy, resolve), /size|MIME/);
  for (const size of [undefined, null, -1, NaN, Infinity, "0", false]) {
    const input = { url, size, mime: "image/png" };
    const report = normalizeReport({ channelId: "C1", rootTs: "1", attachments: [input] }, { sourceChannelId: "C1", workspaceId: "W1" });
    await assert.rejects(validateAttachment(input, policy, resolve), /size/);
    await assert.rejects(validateAttachment(report.attachments[0], policy, resolve), /size/);
  }
  for (const mime of [undefined, null, "", "  ", ["image/png"]]) {
    await assert.rejects(validateAttachment({ url, size: 0, mime }, policy, resolve), /MIME/);
  }
  const safe = await validateAttachment({ url, size: 0, mime: "image/png" }, policy, async () => ["2002:5db8:d822::"]);
  assert.equal(safe.url, url);
});

test("repository execution requires credential-free default-deny network proof", () => {
  assert.deepEqual(validateSandboxReceipt({ credentialsPresent: false, networkDefault: "deny", allowedHosts: ["registry.example.invalid"] }).networkDefault, "deny");
  assert.throws(() => validateSandboxReceipt({ credentialsPresent: true, networkDefault: "deny", allowedHosts: [] }), /credentials/);
  assert.throws(() => validateSandboxReceipt({ credentialsPresent: false, networkDefault: "allow", allowedHosts: [] }), /deny network/);
  assert.throws(() => validateSandboxReceipt({ credentialsPresent: false, networkDefault: "deny", allowedHosts: ["localhost"] }), /invalid/);
});

test("sandbox hosts exclude local names and non-global address literals", () => {
  const receipt = { credentialsPresent: false, networkDefault: "deny" };
  for (const host of ["LOCALHOST", "localhost.", "test.LOCALHOST.", "127.0.0.1", "127.0.0.1.", "127.1", "0x7f000001",
    "169.254.169.254", "10.0.0.1", "172.16.0.1", "192.168.0.1", "::1", "[::1]", "[FE80::1]", "fc00::1",
    "[::ffff:127.0.0.1]", "2002:7f00:1::", "bad/host", "", null]) {
    assert.throws(() => validateSandboxReceipt({ ...receipt, allowedHosts: [host] }), /invalid repository sandbox host/, String(host));
  }
  const allowedHosts = ["Registry.Example.Invalid.", "93.184.216.34", "[2606:4700:4700::1111]"];
  assert.deepEqual(validateSandboxReceipt({ ...receipt, allowedHosts }).allowedHosts,
    ["registry.example.invalid", "93.184.216.34", "2606:4700:4700::1111"]);
});

test("typed coordinator effects reject root posts, off-scope targets, credentials, contacts, and extra fields", () => {
  const id = reportId({ workspaceId: "W1", channelId: "C1", rootTs: "2" });
  const config = { sourceChannelId: "C1", operationsChannelId: "C-OPS", repository: "org/repo", maxOutboundBytes: 512 };
  const base = { schemaVersion: 1, type: "thread-verdict", reportId: id, operationKey: operationKey(id, "thread-verdict"), channelId: "C1", rootTs: "2", sourceRootTs: "2", payload: { verdict: "bug", sourceUrl: "https://slack.example/thread" } };
  assert.equal(validateEffect(base, config), base);
  assert.throws(() => validateEffect({ ...base, rootTs: "" }, config), /root post/);
  assert.throws(() => validateEffect({ ...base, channelId: "C-EVIL" }, config), /off-channel/);
  assert.throws(() => validateEffect({ ...base, payload: { body: "contact me at person@example.com" } }, config), /privacy/);
  assert.throws(() => validateEffect({ ...base, payload: { body: syntheticGitHub } }, config), /privacy/);
  assert.throws(() => validateEffect({ ...base, payload: { rawReport: "data" } }, config), /not allowlisted/);
  assert.equal(validateEffect({ ...base, payload: { body: "build 2026-08-26 09:14:22 id 123456789" } }, config).type, "thread-verdict");
  assert.throws(() => validateEffect({ ...base, payload: { body: "😀😀" } }, { ...config, maxOutboundBytes: 10 }), /budget/);
});

test("thread verdicts and draft PRs require nonblank destination coordinates", async () => {
  const id = reportId({ workspaceId: "W1", channelId: "C1", rootTs: "2" });
  const config = { sourceChannelId: "C1", operationsChannelId: "C-OPS", repository: "org/repo" };
  const verdict = { schemaVersion: 1, type: "thread-verdict", reportId: id, operationKey: operationKey(id, "thread-verdict"), channelId: "C1", rootTs: "2", sourceRootTs: "2" };
  const draft = { schemaVersion: 1, type: "draft-pr", reportId: id, operationKey: operationKey(id, "draft-pr"), repository: "org/repo" };
  assert.equal(validateEffect(draft, config), draft);
  for (const value of [undefined, null, "", "  ", 2]) {
    assert.throws(() => validateEffect({ ...verdict, channelId: value }, config), /off-channel/);
    assert.throws(() => validateEffect({ ...draft, repository: value }, config), /off-repository/);
    for (const channelId of ["C1", "C-OPS"]) {
      const invalid = { ...verdict, channelId, rootTs: value, sourceRootTs: value };
      assert.throws(() => validateEffect(invalid, config), /root post/);
      assert.deepEqual(await reconcileEffect({}, invalid, config), { status: "quarantined", reason: "effect-validation-failed" });
    }
  }
});

test("effect validation is classified and redaction removes every sensitive value", async () => {
  const id = reportId({ workspaceId: "W1", channelId: "C1", rootTs: "privacy" });
  const invalid = { schemaVersion: 1, type: "tracker-upsert", reportId: id, operationKey: operationKey(id, "tracker-upsert"), repository: "evil/repo", payload: { summary: "x" } };
  assert.deepEqual(await reconcileEffect({ lookup: async () => ({ status: "absent" }) }, invalid, { sourceChannelId: "C1", repository: "org/repo" }), { status: "quarantined", reason: "effect-validation-failed" });
  const reason = redactReason(`${syntheticSlack} person@example.com ${syntheticGitHub} second@example.org +1 212 555 0100`);
  assert.doesNotMatch(reason, /xoxb-|ghp_|@|212 555/);
  assert.equal(reason.match(/\[redacted\]/g)?.length, 5);
  assert.equal(reason, "[redacted] [redacted] [redacted] [redacted] [redacted]");
});

test("every missing capability or adapter proof is a fail-closed activation blocker", () => {
  const blockers = activationBlockers({ adapters: {}, capabilities: {}, canaries: {} });
  for (const expected of ["canonical-state-root-missing", "capability:repository.network-deny", "adapter:slack:unqualified", "canary:ambiguous-write:not-passed"]) {
    assert.ok(blockers.includes(expected), expected);
  }
});

test("state persistence rejects credential fields and secret-shaped values", async () => {
  const state = initialState();
  state.setupReceipt = { credentialRefs: ["env:BENNY_SLACK_TOKEN"], token: randomUUID() };
  await assert.rejects(() => writeStateAtomic("/tmp/.codex/benny/security-test", state), /credential field/);
  const valueState = initialState();
  valueState.setupReceipt = { note: syntheticSlack };
  await assert.rejects(() => writeStateAtomic("/tmp/.codex/benny/security-test", valueState), /credential-like/);
});

test("archive metadata and attachment limits must be nonnegative finite counts", async () => {
  const policy = { allowedDomains: ["files.example.invalid"], maxRedirects: 1, maxBytes: 10,
    maxArchiveEntries: 5, maxArchiveExpandedBytes: 10 };
  const input = { url: "https://files.example.invalid/a", size: 1, archiveEntries: 1, archiveExpandedBytes: 5 };
  const resolve = async () => ["93.184.216.34"];
  for (const invalid of [NaN, Infinity, -1, 0.5]) {
    for (const field of ["archiveEntries", "archiveExpandedBytes"])
      await assert.rejects(validateAttachment({ ...input, [field]: invalid }, policy, resolve));
    for (const field of ["maxBytes", "maxArchiveEntries", "maxArchiveExpandedBytes", "maxRedirects"])
      await assert.rejects(validateAttachment(input, { ...policy, [field]: invalid }, resolve));
  }
});

test("normalizing reports preserves archive limits for later validation", async () => {
  const policy = { allowedDomains: ["files.example.invalid"], maxRedirects: 0, maxArchiveEntries: 3, maxArchiveExpandedBytes: 10 };
  const resolve = async () => ["93.184.216.34"];
  for (const metadata of [{ archiveEntries: 4 }, { archiveExpandedBytes: 11 }, { archiveEntries: NaN }]) {
    const report = normalizeReport({
      channelId: "C1", rootTs: "1", attachments: [{ url: "https://files.example.invalid/a", ...metadata }],
    }, { sourceChannelId: "C1", workspaceId: "W1" });
    await assert.rejects(validateAttachment(report.attachments[0], policy, resolve), /archive/);
  }
});
