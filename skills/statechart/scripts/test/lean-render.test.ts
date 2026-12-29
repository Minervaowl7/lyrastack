import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { before, test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { encodeText, renderFlow } from "../lean/backends/mermaid.ts";
import type { Flow, FlowShape } from "../lean/ir.ts";

type RenderFn = (
  text: string,
  options?: { limit?: number; outputLimit?: number; maxEdges?: number },
) => { svg: string };
type MermaidApi = { parse: (text: string) => Promise<unknown> };

const PELE_OPTS = { limit: 1_000_000, outputLimit: 8_000_000, maxEdges: 10_000 };

const here = path.dirname(fileURLToPath(import.meta.url));
const corpus = path.join(here, "lean-corpus");
const guide = fs.readFileSync(path.join(here, "../../references/render.md"), "utf8");
const cssMatch = guide.match(/```css\r?\n([\s\S]*?)```/);
assert.ok(cssMatch, "references/render.md has no css block");
const theme = cssMatch[1];

const cache = path.join(
  process.env.XDG_CACHE_HOME ?? path.join(os.homedir(), ".cache"),
  "statechart",
);

const renderer = (name: string, ...packages: string[]) => {
  const dir = path.join(cache, name);
  const pkgJson = path.join(dir, "package.json");
  if (fs.existsSync(pkgJson)) {
    try {
      const req = createRequire(pkgJson);
      for (const pkg of packages) req.resolve(pkg.slice(0, pkg.lastIndexOf("@")));
      return req;
    } catch {}
  }
  if (process.env.STATECHART_ALLOW_INSTALL !== "1") return;
  const env = Object.fromEntries(
    Object.entries(process.env).filter(([key]) => key.toLowerCase() !== "npm_config_allow_scripts"),
  );
  let npm = "npm";
  const prefix: string[] = [];
  if (process.platform === "win32") {
    const npmCli = [
      process.env.npm_execpath,
      path.join(path.dirname(process.execPath), "node_modules/npm/bin/npm-cli.js"),
    ].find((cli) => cli && /^npm-cli\.c?js$/i.test(path.basename(cli)) && fs.existsSync(cli));
    if (npmCli) {
      npm = process.execPath;
      prefix.push(npmCli);
    } else {
      npm = "npm.cmd";
    }
  }
  const shell = npm === "npm.cmd";
  const installDir = shell ? `"${dir}"` : dir;
  execFileSync(
    npm,
    [...prefix, "install", "--prefix", installDir, "--no-audit", "--no-fund", "--save-exact", ...packages],
    { env, shell, stdio: ["ignore", "pipe", "pipe"] },
  );
  return createRequire(pkgJson);
};

const pele = renderer("test-lean-pele-1.9.0", "pele@1.9.0");
const parser = renderer("test-lean-mermaid-11.16.0", "mermaid@11.16.0", "jsdom@26.1.0");
const renderOptions = {
  skip: (!pele || !parser) && "requires cached renderers or STATECHART_ALLOW_INSTALL=1",
};

let render: RenderFn;
let mermaid: MermaidApi;

before(async () => {
  if (!pele || !parser) return;
  ({ render } = await import(pathToFileURL(pele.resolve("pele")).href));
  const { window } = new (parser("jsdom").JSDOM)("");
  Object.assign(globalThis, { window, document: window.document, DOMParser: window.DOMParser });
  mermaid = (await import(pathToFileURL(parser.resolve("mermaid")).href)).default;
});

const chartFiles: string[] = [];
for (const dirName of fs.readdirSync(corpus).sort()) {
  const dir = path.join(corpus, dirName);
  if (!fs.statSync(dir).isDirectory()) continue;
  for (const file of fs.readdirSync(dir).sort()) {
    if (file.endsWith(".mmd")) chartFiles.push(path.join(dir, file));
  }
}

const usedClasses = new Set<string>();
for (const chart of chartFiles) {
  const rel = path.relative(here, chart);
  const text = fs.readFileSync(chart, "utf8");
  const marks = [...text.matchAll(/^ {2}class (\w+) (\w+)$/gm)];
  for (const [, , cls] of marks) usedClasses.add(cls);

  test(`${rel} renders in Pele 1.9.0 with every class on its SVG node`, renderOptions, () => {
    const { svg } = render(text, PELE_OPTS);
    assert.match(svg, /^<svg /);
    for (const [, id, cls] of marks) {
      assert.match(
        svg,
        new RegExp(`class="pele-node[^"]*\\b${cls}\\b[^"]*" data-id="${id}"`),
        `${rel}: missing class ${cls} on ${id}`,
      );
    }
    if (text.includes("<br/>")) {
      assert.match(svg, /<tspan\b/, `${rel}: expected <tspan> line breaks from <br/>`);
    }
  });

  test(`${rel} parses cleanly in mermaid 11.16.0`, renderOptions, async () => {
    await mermaid.parse(text);
  });
}

test("encodeText breaks arbitrary runs of dashes and brackets", () => {
  for (const raw of ["--", "---", "----", "a---b", "[[", "[[[", "]]", "]]]"]) {
    const encoded = encodeText(raw);
    assert.equal(encoded.includes("--"), false, `${raw} -> ${encoded}`);
    assert.equal(encoded.includes("[["), false, `${raw} -> ${encoded}`);
    assert.equal(encoded.includes("]]"), false, `${raw} -> ${encoded}`);
  }
});

test("references/render.md defines light and dark CSS rules for every Lean flowchart class", () => {
  const allLeanClasses = [
    "target",
    "goalRoot",
    "subRoot",
    "termRoot",
    "closed",
    "sorry",
    "error",
    "open",
    "axiom",
    "native",
    "restsOn",
    "doubtPath",
    "folded",
    "stub",
    "note",
  ];
  for (const cls of new Set([...usedClasses, ...allLeanClasses])) {
    const pattern = new RegExp(`\\.pele \\.${cls} rect\\b`, "g");
    const hits = theme.match(pattern) ?? [];
    assert.ok(hits.length >= 2, `Expected light and dark CSS rules for .pele .${cls}`);
  }
});

const HOSTILE_TOKENS = [
  "-->",
  "-.->",
  "==>",
  "[[",
  "]]",
  "{{",
  "}}",
  "([",
  "])",
  "---",
  "--",
  "%%",
  "%%{init: {}}%%",
  '"',
  "'",
  "`",
  "|>",
  "|",
  "\\",
  "\\n",
  "<br>",
  "<br/>",
  "<b>bold</b>",
  "&lt;",
  "&amp;",
  "#59;",
  "#35;",
  "#quot;",
  "ﬂ°",
  "¶ß",
  "ﬂ°°65¶ß",
  "\0",
  "\r\n",
  "\t",
  "end",
  "subgraph",
  "classDef",
  "class",
  "style",
  "click",
  "direction LR",
  "⊢ ∀ x ∈ s, x ∉ t ∧ (α → β ↔ γ)",
  "x₁ + y₂ ≤ z₀ ≠ 0",
  "⟨a, b⟩ · ▸ ×3 … ────────",
];

const SHAPES: readonly FlowShape[] = ["box", "round", "hexagon", "circle", "stub"];

test("fast-check: hostile labels across all flowchart shapes parse in mermaid 11.16.0 and render in Pele 1.9.0", renderOptions, async (t) => {
  try {
    import.meta.resolve("fast-check");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ERR_MODULE_NOT_FOUND") throw error;
    return t.skip("requires the statechart fast-check dev dependency");
  }
  const { default: fc } = await import("fast-check");
  const hostileString = fc
    .array(fc.oneof(fc.constantFrom(...HOSTILE_TOKENS), fc.string({ maxLength: 16 })), {
      minLength: 1,
      maxLength: 5,
    })
    .map((parts) => parts.join(" "));

  await fc.assert(
    fc.asyncProperty(
      hostileString,
      fc.array(
        fc.record({
          shape: fc.constantFrom(...SHAPES),
          lines: fc.array(hostileString, { minLength: 1, maxLength: 4 }),
        }),
        { minLength: 2, maxLength: 5 },
      ),
      hostileString,
      hostileString,
      fc.boolean(),
      fc.boolean(),
      async (title, nodeSpecs, edgeLabel, groupTitle, dotted, thick) => {
        const flow: Flow = {
          title,
          nodes: nodeSpecs.map((spec, i) => ({
            id: `n${i}`,
            lines: spec.lines,
            shape: spec.shape,
            classes: i === 0 ? ["target"] : i === 1 ? ["sorry"] : [],
          })),
          edges: nodeSpecs.slice(1).map((_, i) => ({
            from: "n0",
            to: `n${i + 1}`,
            label: edgeLabel,
            dotted,
            thick,
          })),
          groups: [{ title: groupTitle, nodes: ["n0", "n1"] }],
          legend: [{ text: "Uses sorry", cls: "sorry" }],
        };
        const text = renderFlow(flow);
        assert.doesNotMatch(text, /[ﬂ°¶ß]/, "raw Mermaid placeholder leaked into output");
        await mermaid.parse(text);
        const { svg } = render(text, PELE_OPTS);
        assert.match(svg, /^<svg /);
      },
    ),
    { numRuns: 200 },
  );
});
