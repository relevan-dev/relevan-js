// A parser of the answer Markdown into a small tree with no HTML. A renderer
// builds elements from the tree and never sets HTML, so the answer cannot add
// a tag, a script, or a style. The parser covers what the answer model writes:
// paragraphs, headings, lists, quotes, code, emphasis, links, and the citation
// markers [n]. It follows CommonMark for backslash escapes, so the API's
// escaped text, such as "[1]\:", shows as "[1]:". Raw HTML stays text. It
// parses a partial answer too, so a stream can render as it arrives.

import { type AnswerInline, parseInline } from "./ask-markdown-inline.js";

export type { AnswerInline } from "./ask-markdown-inline.js";

/** A block of an answer. */
export type AnswerBlock =
  | { type: "paragraph"; children: AnswerInline[] }
  | { type: "heading"; level: number; children: AnswerInline[] }
  | { type: "list"; ordered: boolean; start: number; items: AnswerBlock[][] }
  | { type: "code"; text: string }
  | { type: "quote"; children: AnswerBlock[] }
  | { type: "rule" };

const FENCE = /^ {0,3}(`{3,}|~{3,})/;
const HEADING = /^ {0,3}(#{1,6})(?:[ \t]+|$)(.*?)(?:[ \t]+#+)?[ \t]*$/;
const RULE = /^ {0,3}(?:(?:\*[ \t]*){3,}|(?:-[ \t]*){3,}|(?:_[ \t]*){3,})$/;
const QUOTE = /^ {0,3}> ?/;
const LIST_ITEM = /^( {0,3})([-*+]|\d{1,9}[.)])([ \t]+|$)/;
const DIGIT = /\d/;

function isBlank(line: string): boolean {
  return line.trim() === "";
}

/** The columns of indent of a line, a tab to the next multiple of 4. */
function indentOf(line: string): number {
  let width = 0;
  for (const char of line) {
    if (char === " ") {
      width += 1;
    } else if (char === "\t") {
      width += 4 - (width % 4);
    } else {
      break;
    }
  }
  return width;
}

/** The line with up to `width` columns of indent removed. */
function dedent(line: string, width: number): string {
  let removed = 0;
  let index = 0;
  while (index < line.length && removed < width && (line[index] === " " || line[index] === "\t")) {
    removed += line[index] === " " ? 1 : 4 - (removed % 4);
    index += 1;
  }
  return line.slice(index);
}

function startsBlock(line: string): boolean {
  return [FENCE, HEADING, RULE, QUOTE, LIST_ITEM].some((pattern) => pattern.test(line));
}

interface ListMarker {
  ordered: boolean;
  bullet: string;
  start: number;
  contentIndent: number;
  rest: string;
}

function listMarkerOf(line: string): ListMarker | undefined {
  const match = LIST_ITEM.exec(line);
  if (match === null) {
    return undefined;
  }
  const [whole, indent = "", marker = "", space = ""] = match;
  const ordered = DIGIT.test(marker);
  const rest = line.slice(whole.length);
  // A marker followed by 5 or more spaces starts its content after one space.
  const wide = space.length > 4;
  return {
    ordered,
    bullet: ordered ? marker.slice(-1) : marker,
    start: ordered ? Number(marker.slice(0, -1)) : 1,
    contentIndent: indent.length + marker.length + (space.length === 0 || wide ? 1 : space.length),
    rest: wide ? `${space.slice(1)}${rest}` : rest,
  };
}

/** True when the item of `marker` goes on at line `index`. */
function itemContinues(
  lines: string[],
  index: number,
  marker: ListMarker,
  itemLines: string[],
): boolean {
  const line = lines[index] ?? "";
  if (isBlank(line)) {
    const after = lines.slice(index + 1).find((next) => !isBlank(next));
    return after !== undefined && indentOf(after) >= marker.contentIndent;
  }
  if (indentOf(line) >= marker.contentIndent) {
    return true;
  }
  // A lazy continuation line of the paragraph of the item.
  return !startsBlock(line) && !isBlank(itemLines.at(-1) ?? "");
}

/** The lines of one list item, and the index after them. */
function itemLinesOf(lines: string[], from: number, marker: ListMarker) {
  const itemLines = [marker.rest];
  let index = from + 1;
  while (index < lines.length && itemContinues(lines, index, marker, itemLines)) {
    const line = lines[index] ?? "";
    itemLines.push(
      indentOf(line) >= marker.contentIndent ? dedent(line, marker.contentIndent) : line,
    );
    index += 1;
  }
  return { itemLines, next: index };
}

/** A parser of one kind of block: the index after the block, or undefined when the line at `index` does not start one. */
type BlockRule = (lines: string[], index: number, blocks: AnswerBlock[]) => number | undefined;

const listRule: BlockRule = (lines, from, blocks) => {
  const first = listMarkerOf(lines[from] ?? "");
  if (first === undefined) {
    return undefined;
  }
  const items: AnswerBlock[][] = [];
  let marker: ListMarker | undefined = first;
  let index = from;
  while (marker !== undefined) {
    const item = itemLinesOf(lines, index, marker);
    items.push(parseBlocks(item.itemLines));
    index = item.next;
    let nextIndex = index;
    while (nextIndex < lines.length && isBlank(lines[nextIndex] ?? "")) {
      nextIndex += 1;
    }
    const next = listMarkerOf(lines[nextIndex] ?? "");
    marker = next?.ordered === first.ordered && next.bullet === first.bullet ? next : undefined;
    if (marker !== undefined) {
      index = nextIndex;
    }
  }
  blocks.push({ type: "list", ordered: first.ordered, start: first.start, items });
  return index;
};

/** A fenced code block. An open fence runs to the end, as a streamed answer can stop inside it. */
const fenceRule: BlockRule = (lines, from, blocks) => {
  const line = lines[from] ?? "";
  const mark = FENCE.exec(line)?.[1];
  if (mark === undefined) {
    return undefined;
  }
  const fenceIndent = indentOf(line);
  const closes = (codeLine: string) => {
    const trimmed = codeLine.trim();
    return trimmed.startsWith(mark) && trimmed.replaceAll(mark.charAt(0), "") === "";
  };
  let index = from + 1;
  const code: string[] = [];
  while (index < lines.length && !closes(lines[index] ?? "")) {
    code.push(dedent(lines[index] ?? "", fenceIndent));
    index += 1;
  }
  blocks.push({ type: "code", text: code.join("\n") });
  return Math.min(index + 1, lines.length);
};

const headingRule: BlockRule = (lines, index, blocks) => {
  const heading = HEADING.exec(lines[index] ?? "");
  if (heading === null) {
    return undefined;
  }
  blocks.push({
    type: "heading",
    level: (heading[1] ?? "#").length,
    children: parseInline(heading[2] ?? ""),
  });
  return index + 1;
};

const ruleRule: BlockRule = (lines, index, blocks) => {
  if (!RULE.test(lines[index] ?? "")) {
    return undefined;
  }
  blocks.push({ type: "rule" });
  return index + 1;
};

const quoteRule: BlockRule = (lines, from, blocks) => {
  let index = from;
  const quoted: string[] = [];
  while (index < lines.length && QUOTE.test(lines[index] ?? "")) {
    quoted.push((lines[index] ?? "").replace(QUOTE, ""));
    index += 1;
  }
  if (quoted.length === 0) {
    return undefined;
  }
  blocks.push({ type: "quote", children: parseBlocks(quoted) });
  return index;
};

const paragraphRule: BlockRule = (lines, from, blocks) => {
  const paragraph = [lines[from] ?? ""];
  let index = from + 1;
  while (index < lines.length && !isBlank(lines[index] ?? "") && !startsBlock(lines[index] ?? "")) {
    paragraph.push(lines[index] ?? "");
    index += 1;
  }
  blocks.push({
    type: "paragraph",
    children: parseInline(paragraph.map((line) => line.trim()).join("\n")),
  });
  return index;
};

const BLOCK_RULES: BlockRule[] = [
  fenceRule,
  headingRule,
  ruleRule,
  quoteRule,
  listRule,
  paragraphRule,
];

function parseBlocks(lines: string[]): AnswerBlock[] {
  const blocks: AnswerBlock[] = [];
  let index = 0;
  while (index < lines.length) {
    if (isBlank(lines[index] ?? "")) {
      index += 1;
      continue;
    }
    let next: number | undefined;
    for (const rule of BLOCK_RULES) {
      next ??= rule(lines, index, blocks);
    }
    index = next ?? index + 1;
  }
  return blocks;
}

/** Parses the answer Markdown into blocks. */
export function parseAnswerMarkdown(markdown: string): AnswerBlock[] {
  return parseBlocks(markdown.replaceAll("\r\n", "\n").split("\n"));
}
