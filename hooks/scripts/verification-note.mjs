// Stop only checks for a visible note. It never certifies that a command ran.
const label = /^(?:verification|验证)(?:\s*[:：]|。|\.(?=\s|$))/iu;
const bareLabel = /^(?:verification|验证)$/iu;
const placeholder = /^(?:\[\s?\]\s*)?_*(?:todo|tbd|待补充?|待验证|待定)[.。]?_*$/iu;
const invisible = /[\p{Cf}\p{Default_Ignorable_Code_Point}]/gu;
const item = /^( {0,3})(>|[-+*]|\d{1,9}[.)])( +|$)/;
const heading = /^ {0,3}#{1,6}(?: +|$)/;
const fence = /^ {0,3}(`{3,}|~{3,})(.*)$/;
const divider = /^ {0,3}(?:(?:- *){3,}|(?:\* *){3,}|(?:_ *){3,})$/;
const reference = /^ {0,3}\[[^\]\n]+\]:[ \t]*(?:\n[ \t]*)?(?:<[^>\n]*>|\S+)(?:[ \t\n]+(?:"[^"]*"|'[^']*'|\([^)]*\)))?[ \t]*(?:\n|$)/;
const blanks = /&(?:nbsp|NonBreakingSpace|ensp|emsp(?:13|14)?|numsp|puncsp|thinsp|hairsp|(?:Negative)?(?:VeryThin|Thin|Medium|Thick)Space|Tab|NewLine|shy|ZeroWidthSpace|zwnj|zwj|lrm|rlm|NoBreak|ApplyFunction|af|InvisibleTimes|it|InvisibleComma|ic);/g;

function visible(text) {
  // Keep code spans visible without interpreting labels or markup inside them.
  return text.replace(/\\[`&<\\]/g, "·")
    .replace(/(?<!`)(`+)(?!`)([\s\S]*?)(?<!`)\1(?!`)/g, (_, ticks, body) =>
      placeholder.test(body.trim()) ? body : "·")
    .replace(/<!--(?:-?>|[\s\S]*?(?:-->|$))/g, "")
    .replace(/<\/?[a-z][\w-]*(?:\s(?:[^"'<>]|"[^"]*"|'[^']*')*)?\/?>/gi, "")
    .replace(/\]\((?:<[^>]*>|[^\s"]*)\s+(?:"(?:\\.|[^"\\])*"|'[^']*'|\([^)]*\))\)/g, "]")
    .replace(blanks, " ")
    .replace(/&#(x[\da-f]{1,8}|\d{1,8});/gi, (_, digits) => {
      const n = Number.parseInt(digits.replace(/^x/i, "0x"));
      return n <= 0x10ffff && /^[\s\p{Cf}\p{Default_Ignorable_Code_Point}]$/u.test(String.fromCodePoint(n)) ? " " : "·";
    })
    .replace(invisible, "").replaceAll("*", "");
}

function noteBody(text) {
  // Skip repeated labels and empty list markers without rescanning the entire tail.
  const prefix = /(?:[>*\s]+|#{1,6}(?=\s)|(?<=\s)#+$|[-+](?=\s|$)|\d{1,9}[.)](?=\s|$)|(?:verification|验证)(?:\s*[:：]|。|\.(?=\s|$)))/iuy;
  let start = 0;
  while (prefix.exec(text)) start = prefix.lastIndex;
  const value = text.slice(start).trim();
  return bareLabel.test(value) || /^[-_]+$/.test(value) ? "" : value;
}

function expandTabs(line) {
  let added = 0;
  return line.replace(/\t/g, (_, at) => {
    const count = 4 - ((at + added) % 4);
    added += count - 1;
    return " ".repeat(count);
  });
}

function* blocks(message) {
  // A quote consumes a marker on each line. A list consumes its content indent.
  const containers = [];
  let paragraph = [];
  let opened = null;
  let comment = false;
  let emptyItem = false;
  const block = (kind, text) => ({ kind, text, depth: containers.length, quoted: containers.includes(">") });
  function flush(setext = false) {
    let text = paragraph.join("\n");
    paragraph = [];
    while (reference.test(text)) text = text.replace(reference, "");
    return block(setext ? "setext" : "paragraph", text);
  }

  for (let line of message.split(/\r\n?|\n/)) {
    if (line.includes("\t")) line = expandTabs(line);
    if (emptyItem && /^ *$/.test(line)) containers.pop();
    emptyItem = false;
    let matched = 0;
    for (const indent of containers) {
      if (indent === ">") {
        const quote = /^ {0,3}> ?/.exec(line);
        if (!quote) break;
        line = line.slice(quote[0].length);
      } else {
        if (!line.startsWith(" ".repeat(indent))) break;
        line = line.slice(indent);
      }
      matched++;
    }

    if (matched < containers.length) {
      if (/^ *$/.test(line) && !containers.includes(">")) {
        if (paragraph.length) yield flush();
        continue;
      }
      if (paragraph.length && !/^ *$/.test(line) && !item.test(line) && !heading.test(line) && !fence.test(line) && !divider.test(line)) {
        paragraph.push(line);
        continue;
      }
      if (paragraph.length) yield flush();
      containers.length = matched;
      opened = null;
      comment = false;
      yield block("exit", "");
    }
    if (opened) {
      const close = fence.exec(line);
      if (close?.[1].startsWith(opened) && /^ *$/.test(close[2])) opened = null;
      else yield block("code", line);
      continue;
    }
    if (/^ *$/.test(line)) {
      if (paragraph.length) yield flush();
      continue;
    }
    if (paragraph.length && /^ {0,3}(?:=+|-+) *$/.test(line)) {
      const title = flush(true);
      if (title.text) yield title;
      else if (line.includes("=")) paragraph.push(line);
      continue;
    }
    let marker;
    if (divider.test(line)) {
      if (paragraph.length) yield flush();
      continue;
    }
    while ((marker = item.exec(line))) {
      if (paragraph.length) yield flush();
      const [, pad, bullet, spaces] = marker;
      const width = pad.length + bullet.length + (bullet === ">" || spaces.length > 4 ? 1 : spaces.length || 1);
      containers.push(bullet === ">" ? ">" : width);
      line = line.slice(width);
      emptyItem = bullet !== ">" && !line;
    }
    if (!line) continue;
    if (comment || (!paragraph.length && /^ {0,3}<!--/.test(line))) {
      const end = line.indexOf("-->");
      comment = end < 0;
      if (comment) continue;
      line = line.slice(end + 3);
    }
    const start = fence.exec(line);
    if (start && !(start[1][0] === "`" && start[2].includes("`"))) {
      if (paragraph.length) yield flush();
      opened = start[1];
    } else if (heading.test(line) || divider.test(line)) {
      if (paragraph.length) yield flush();
      if (heading.test(line)) yield block("heading", line.replace(heading, "").replace(/ #+ *$/, ""));
    } else if (!paragraph.length && line.startsWith("    ")) {
      yield block("code", line);
    } else {
      paragraph.push(line);
    }
  }
  if (paragraph.length) yield flush();
}

export function hasVerificationNote(message) {
  if (typeof message !== "string" || !/verification|验证/iu.test(message)) return false;
  let section = null;
  for (const { kind, text, depth, quoted } of blocks(message)) {
    if (kind === "exit") {
      if (section > depth) section = null;
      continue;
    }
    if (kind === "code" && section === null) continue;
    const lines = (kind === "code" ? text : visible(text)).split("\n").map(line => line.trim()).filter(Boolean);
    if (!lines.length) continue;
    const title = kind === "heading" || kind === "setext";
    if (title && section === depth) section = null;
    for (const line of lines) {
      const startsNote = !quoted && (label.test(line) || (title && lines.length === 1 && bareLabel.test(line)));
      if (section !== null || startsNote) {
        const body = noteBody(line);
        if (placeholder.test(body)) section = null;
        else if (body) return true;
        else if (section === null && (kind !== "setext" || lines.length === 1)) section = depth;
      }
      if (kind === "setext" && section === null) break;
    }
  }
  return false;
}
