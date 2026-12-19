// The inline part of the answer Markdown parser: escapes, code spans,
// emphasis, links, bare URLs, and the citation markers [n]. See ask-markdown.ts.

/** An inline node of an answer. */
export type AnswerInline =
  | { type: "text"; text: string }
  | { type: "strong"; children: AnswerInline[] }
  | { type: "emphasis"; children: AnswerInline[] }
  | { type: "code"; text: string }
  /** A link of the answer. Its URL is untrusted: a renderer links it only when it allows the URL. */
  | { type: "link"; url: string; children: AnswerInline[] }
  /** A citation marker [n]: the result with the short id `ref`. */
  | { type: "citation"; ref: number }
  | { type: "break" };

const ASCII_PUNCTUATION = "!\"#$%&'()*+,-./:;<=>?@[\\]^_`{|}~";
const CITATION = /^\[(\d{1,4}(?:,[ \t]?\d{1,4}){0,15})\]/;
const BARE_URL = /^https?:\/\/[^\s<>()[\]\\`]+/i;
const LINK_DESTINATION = /^\(([^\s()<>]+)\)/;
const TRAILING_PUNCTUATION = /[.,;:!?'"]+$/;
const WORD_CHARACTER = /[\p{L}\p{N}]/u;
const SPACE = /\s/;

/** Adds text to the nodes, joined to a text node before it. */
function pushText(nodes: AnswerInline[], text: string): void {
  const last = nodes.at(-1);
  if (last?.type === "text") {
    last.text += text;
  } else if (text !== "") {
    nodes.push({ type: "text", text });
  }
}

/** The run of backticks at `index`. */
function backticksAt(text: string, index: number): string {
  let end = index;
  while (text[end] === "`") {
    end += 1;
  }
  return text.slice(index, end);
}

/** A parser of one kind of inline node: the index after the node, or undefined when the text at `index` is not one. */
type InlineRule = (text: string, index: number, nodes: AnswerInline[]) => number | undefined;

/** A backslash escape: an escaped ASCII punctuation character is text, and a backslash before a line end is a break. */
const escapeRule: InlineRule = (text, index, nodes) => {
  if (text[index] !== "\\") {
    return undefined;
  }
  const next = text[index + 1] ?? "";
  if (next === "\n") {
    nodes.push({ type: "break" });
    return index + 2;
  }
  if (next !== "" && ASCII_PUNCTUATION.includes(next)) {
    pushText(nodes, next);
    return index + 2;
  }
  return undefined;
};

const codeRule: InlineRule = (text, index, nodes) => {
  if (text[index] !== "`") {
    return undefined;
  }
  const run = backticksAt(text, index);
  const close = text.indexOf(run, index + run.length);
  if (close === -1) {
    pushText(nodes, run);
    return index + run.length;
  }
  const code = text.slice(index + run.length, close).replaceAll("\n", " ");
  const padded =
    code.length > 2 && code.startsWith(" ") && code.endsWith(" ") && code.trim() !== "";
  nodes.push({ type: "code", text: padded ? code.slice(1, -1) : code });
  return close + run.length;
};

/** The index of the "]" that closes the link text opened at `index`, or -1. */
function linkTextEnd(text: string, index: number): number {
  let depth = 0;
  for (let close = index + 1; close < text.length; close += 1) {
    const char = text[close];
    if (char === "\\") {
      close += 1;
    } else if (char === "[") {
      depth += 1;
    } else if (char === "]" && depth === 0) {
      return close;
    } else if (char === "]") {
      depth -= 1;
    }
  }
  return -1;
}

const linkRule: InlineRule = (text, index, nodes) => {
  if (text[index] !== "[") {
    return undefined;
  }
  const close = linkTextEnd(text, index);
  const destination = close === -1 ? null : LINK_DESTINATION.exec(text.slice(close + 1));
  if (destination === null || destination === undefined) {
    return undefined;
  }
  nodes.push({
    type: "link",
    url: destination[1] ?? "",
    children: parseInline(text.slice(index + 1, close)),
  });
  return close + 1 + destination[0].length;
};

const citationRule: InlineRule = (text, index, nodes) => {
  const citation = text[index] === "[" ? CITATION.exec(text.slice(index)) : null;
  if (citation === null) {
    return undefined;
  }
  for (const ref of (citation[1] ?? "").split(",")) {
    nodes.push({ type: "citation", ref: Number(ref.trim()) });
  }
  return index + citation[0].length;
};

/** True when the delimiter at `index` closes emphasis. */
function closesAt(text: string, index: number, from: number, delimiter: string): boolean {
  if (!text.startsWith(delimiter, index) || index === from || SPACE.test(text[index - 1] ?? " ")) {
    return false;
  }
  const after = text[index + delimiter.length] ?? " ";
  if (delimiter.length === 1 && after === delimiter) {
    return false;
  }
  return !delimiter.startsWith("_") || !WORD_CHARACTER.test(after);
}

/** The index of the delimiter that closes emphasis opened before `from`, or -1. */
function closingDelimiter(text: string, from: number, delimiter: string): number {
  let index = from;
  while (index < text.length) {
    if (text[index] === "\\") {
      index += 2;
    } else if (text[index] === "`") {
      const run = backticksAt(text, index);
      const close = text.indexOf(run, index + run.length);
      index = close === -1 ? index + run.length : close + run.length;
    } else if (closesAt(text, index, from, delimiter)) {
      return index;
    } else {
      index += 1;
    }
  }
  return -1;
}

const emphasisRule: InlineRule = (text, index, nodes) => {
  const char = text[index];
  if (char !== "*" && char !== "_") {
    return undefined;
  }
  const delimiter = text[index + 1] === char ? char + char : char;
  const intraword = char === "_" && WORD_CHARACTER.test(text[index - 1] ?? " ");
  const opens = !intraword && !SPACE.test(text[index + delimiter.length] ?? " ");
  const close = opens ? closingDelimiter(text, index + delimiter.length, delimiter) : -1;
  if (close === -1) {
    pushText(nodes, delimiter);
    return index + delimiter.length;
  }
  const children = parseInline(text.slice(index + delimiter.length, close));
  nodes.push(
    delimiter.length === 2 ? { type: "strong", children } : { type: "emphasis", children },
  );
  return close + delimiter.length;
};

/** A bare http or https URL, as GitHub Markdown links it. Punctuation at its end ends the sentence. */
const bareUrlRule: InlineRule = (text, index, nodes) => {
  if (WORD_CHARACTER.test(text[index - 1] ?? " ")) {
    return undefined;
  }
  const bare = BARE_URL.exec(text.slice(index, index + 2048));
  if (bare === null) {
    return undefined;
  }
  const url = bare[0].replace(TRAILING_PUNCTUATION, "");
  nodes.push({ type: "link", url, children: [{ type: "text", text: url }] });
  return index + url.length;
};

const RULES_BY_CHARACTER = new Map<string, InlineRule[]>([
  ["\\", [escapeRule]],
  ["`", [codeRule]],
  ["[", [linkRule, citationRule]],
  ["*", [emphasisRule]],
  ["_", [emphasisRule]],
  ["h", [bareUrlRule]],
  ["H", [bareUrlRule]],
]);

/** Parses the inline Markdown of one block. A line break inside the block is a space. */
export function parseInline(text: string): AnswerInline[] {
  const nodes: AnswerInline[] = [];
  let index = 0;
  while (index < text.length) {
    const char = text[index] ?? "";
    let next: number | undefined;
    for (const rule of RULES_BY_CHARACTER.get(char) ?? []) {
      next ??= rule(text, index, nodes);
    }
    if (next === undefined) {
      pushText(nodes, char === "\n" ? " " : char);
      next = index + 1;
    }
    index = next;
  }
  return nodes;
}
