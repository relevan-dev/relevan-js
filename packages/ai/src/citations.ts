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

/** True when the text holds `url` as a whole URL, not as the start of a longer one. */
function mentionsUrl(text: string, url: string): boolean {
  const target = withoutTrailingSlash(url);
  let from = text.indexOf(target);
  while (from !== -1) {
    let end = from + target.length;
    while (text[end] === "/") {
      end += 1;
    }
    if (!continuesUrl(text, end)) {
      return true;
    }
    from = text.indexOf(target, from + 1);
  }
  return false;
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
 * cited when the text of the answer holds its URL, or its id in brackets, such
 * as `[doc-12]`, or when a source part of the answer has its URL. A result
 * that several searches returned counts once, for the last of them.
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
  const cited = new Map<string, CitedResult>();
  for (const output of searchOutputs(result)) {
    for (const hit of output.results) {
      const byUrl =
        hit.url !== undefined &&
        hit.url !== "" &&
        (mentionsUrl(text, hit.url) || sources.has(withoutTrailingSlash(hit.url)));
      if (byUrl || text.includes(`[${hit.id}]`)) {
        const key = JSON.stringify([output.index, hit.id]);
        cited.delete(key);
        cited.set(key, { ...hit, index: output.index, queryId: output.queryId });
      }
    }
  }
  return [...cited.values()];
}
