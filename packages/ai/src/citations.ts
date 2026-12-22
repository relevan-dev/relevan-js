// Finds the search results that an answer cites. It reads the end event of a
// generation: `onEnd` and `onFinish` of the AI SDK, and `onFinish` of Mastra.

import {
  type RelevanSearchOutput,
  type RelevanToolResult,
  searchOutputsOf,
} from "./search-output.js";

/** The parts of one step of a generation that this package reads. */
export interface GenerationStep {
  text?: string;
  toolResults?: readonly unknown[];
  sources?: readonly unknown[];
}

/**
 * The parts of the end event of a generation that this package reads. The
 * event of `generateText`, `streamText`, and `ToolLoopAgent` in the AI SDK,
 * and of `agent.generate` and `agent.stream` in Mastra, all fit it.
 */
export interface GenerationResult extends GenerationStep {
  steps?: readonly GenerationStep[];
}

/** A result that the answer cites, with the search that returned it. */
export interface CitedResult extends RelevanToolResult {
  index: string;
  queryId: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

/** The URL of a source part: `url` in the AI SDK, `payload.url` in Mastra. */
function sourceUrl(part: unknown): string | undefined {
  if (!isRecord(part)) {
    return undefined;
  }
  const holder = isRecord(part["payload"]) ? part["payload"] : part;
  return typeof holder["url"] === "string" ? holder["url"] : undefined;
}

function withoutTrailingSlash(url: string): string {
  let end = url.length;
  while (end > 1 && url[end - 1] === "/") {
    end -= 1;
  }
  return url.slice(0, end);
}

/** True for an absolute URL with a host, such as `https://docs.example.test/keys`. */
function isAbsoluteUrl(url: string): boolean {
  return /^[a-z][a-z0-9+.-]*:\/\/[^/?#\s]+/i.test(url);
}

/**
 * True when the text at `end` continues a URL, so the match before it is part
 * of a longer URL. A dot continues a URL only before a word character, so a
 * full stop after a link ends it.
 */
function continuesUrl(text: string, end: number): boolean {
  const character = text[end];
  if (character === undefined) {
    return false;
  }
  if (character === ".") {
    return /\w/.test(text[end + 1] ?? "");
  }
  return /[\w\-~/%?#=&+]/.test(character);
}

/**
 * True when the text at `start` follows a character that a URL holds, so the
 * match is inside another URL, such as `https://a.test/?next=https://b.test`.
 */
function followsUrl(text: string, start: number): boolean {
  return /[\w.\-~/%?#=&+:@]/.test(text[start - 1] ?? "");
}

/** True when the text holds `target` as a whole URL, not as a part of a longer one. */
function mentionsWhole(text: string, target: string): boolean {
  let from = text.indexOf(target);
  while (from !== -1) {
    let end = from + target.length;
    while (text[end] === "/") {
      end += 1;
    }
    if (!continuesUrl(text, end) && !followsUrl(text, from)) {
      return true;
    }
    from = text.indexOf(target, from + 1);
  }
  return false;
}

/** True when the text holds `url` as a whole URL, not as a part of a longer one. */
function mentionsUrl(text: string, url: string): boolean {
  return mentionsWhole(text, withoutTrailingSlash(url));
}

/**
 * The tokens that the text writes in brackets: `[a, b]` gives `a` and `b`.
 * The text of a Markdown link, `[label](url)`, is not a citation.
 */
function bracketTokens(text: string): Set<string> {
  const tokens = new Set<string>();
  for (const match of text.matchAll(/\[([^[\]\n]+)\](?!\()/g)) {
    for (const part of (match[1] ?? "").split(/[,;]/)) {
      const token = part.trim();
      if (token !== "") {
        tokens.add(token);
      }
    }
  }
  return tokens;
}

/**
 * True when the text cites the id `id` in brackets. The model sees the id of
 * each result, but it may still number the results as footnotes. So `[n]`
 * cites the id `n` only when no other result is the n-th that the model saw,
 * by its rank in its search or in the order of the searches.
 */
function citesId(
  tokens: ReadonlySet<string>,
  id: string,
  ranked: readonly { id: string; position: number }[],
): boolean {
  if (!tokens.has(id)) {
    return false;
  }
  if (!/^\d+$/.test(id)) {
    return true;
  }
  const number = Number(id);
  return ranked.every(
    (result, index) => result.id === id || (result.position !== number - 1 && index !== number - 1),
  );
}

/** The steps of a result, or the result itself when it has no steps. */
function stepsOf(result: GenerationResult): readonly GenerationStep[] {
  return result.steps && result.steps.length > 0 ? result.steps : [result];
}

/** The search tool outputs of a generation, in the order the tools ran. */
export function searchOutputs(result: GenerationResult): RelevanSearchOutput[] {
  return stepsOf(result).flatMap((step) => searchOutputsOf(step.toolResults));
}

/**
 * The search results that the answer of a generation cites. A result counts as
 * cited when the text of the answer holds its absolute URL as a whole URL, or
 * its id as a whole token in brackets, such as `[doc-12]` or
 * `[doc-12, doc-14]`, or when a source part of the answer has its URL. A
 * result that several searches returned counts once, for the last of them.
 */
export function citedResults(result: GenerationResult): CitedResult[] {
  const steps = stepsOf(result);
  const text = steps.map((step) => step.text ?? "").join("\n");
  const sources = new Set(
    steps
      .flatMap((step) => step.sources ?? [])
      .map(sourceUrl)
      .filter((url) => url !== undefined)
      .map(withoutTrailingSlash),
  );
  const tokens = bracketTokens(text);
  const outputs = searchOutputs(result);
  const ranked = outputs.flatMap((output) => output.results);
  const cited = new Map<string, CitedResult>();
  for (const output of outputs) {
    for (const hit of output.results) {
      const byUrl =
        hit.url !== undefined &&
        isAbsoluteUrl(hit.url) &&
        (mentionsUrl(text, hit.url) || sources.has(withoutTrailingSlash(hit.url)));
      if (byUrl || citesId(tokens, hit.id, ranked)) {
        const key = JSON.stringify([output.index, hit.id]);
        cited.delete(key);
        cited.set(key, { ...hit, index: output.index, queryId: output.queryId });
      }
    }
  }
  return [...cited.values()];
}
