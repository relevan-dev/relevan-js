import type { SearchHit } from "@relevan-dev/client/server";

import { MockLanguageModelV4, convertArrayToReadableStream } from "ai/test";

type LanguageModelV4GenerateResult = Awaited<ReturnType<MockLanguageModelV4["doGenerate"]>>;
type LanguageModelV4Content = LanguageModelV4GenerateResult["content"][number];

export const API = "https://api.example.test";
export const FEEDBACK_URL = `${API}/v1-beta/acme/indexes/docs/feedback`;
export const SEARCH_URL = `${API}/v1/acme/indexes/docs/search`;

/** A search hit with the fields the API always sends. */
export function searchHit(id: string, document: Record<string, unknown>): SearchHit {
  return { id, score: 1, document, explanation: "", matchedFields: [], matchedTerms: [] };
}

export const HITS = [
  searchHit("doc-1", { title: "Rotate an API key", url: "https://docs.example.test/keys/rotate" }),
  searchHit("doc-2", { title: "Rate limits", url: "https://docs.example.test/limits" }),
  searchHit("doc-3", { title: "Billing", body: "Plans and invoices." }),
];

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

/** A Relevan API that answers each search with `hits`, records each call, and takes each feedback with 202. */
export function fakeRelevanApi(
  hits: SearchHit[] = HITS,
  options: { queryIds?: string[]; feedbackStatus?: number } = {},
) {
  const calls: { url: string; headers: Record<string, string>; body: unknown }[] = [];
  const queryIds = [...(options.queryIds ?? ["q-1", "q-2", "q-3"])];
  const fetchMock = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    await Promise.resolve();
    const url = input instanceof Request ? input.url : input.toString();
    const headers = Object.fromEntries(new Headers(init?.headers).entries());
    const body = typeof init?.body === "string" ? init.body : "";
    calls.push({ url, headers, body: body === "" ? undefined : JSON.parse(body) });
    if (url.endsWith("/search")) {
      return jsonResponse({
        results: hits,
        searchContext: {
          queryId: queryIds.shift() ?? "q-x",
          sessionId: "s-api",
          totalHits: hits.length,
        },
      });
    }
    const status = options.feedbackStatus ?? 202;
    return jsonResponse({ message: status === 202 ? "Feedback accepted" : "Refused" }, status);
  };
  const bodiesOf = (url: string) =>
    calls.filter((call) => call.url === url).map((call) => call.body);
  return {
    calls,
    fetch: fetchMock,
    feedback: () => bodiesOf(FEEDBACK_URL),
    searches: () => bodiesOf(SEARCH_URL),
  };
}

const usage = {
  inputTokens: { total: 10, noCache: 10, cacheRead: undefined, cacheWrite: undefined },
  outputTokens: { total: 10, text: 10, reasoning: undefined },
};

/** One step of a scripted model: the parts it answers with. */
function step(content: LanguageModelV4Content[]): LanguageModelV4GenerateResult {
  const calls = content.some((part) => part.type === "tool-call");
  return {
    content,
    finishReason: { unified: calls ? "tool-calls" : "stop", raw: undefined },
    usage,
    warnings: [],
  };
}

/** A tool call part of a scripted step. */
export function toolCall(
  toolName: string,
  input: unknown,
  id = `call-${toolName}`,
): LanguageModelV4Content {
  return { type: "tool-call", toolCallId: id, toolName, input: JSON.stringify(input) };
}

/** A text part of a scripted step. */
export function text(value: string): LanguageModelV4Content {
  return { type: "text", text: value };
}

type LanguageModelV4StreamResult = Awaited<ReturnType<MockLanguageModelV4["doStream"]>>;
type LanguageModelV4StreamPart =
  LanguageModelV4StreamResult["stream"] extends ReadableStream<infer Part> ? Part : never;

/** The same step as a stream of parts. */
function streamedStep(content: LanguageModelV4Content[]): LanguageModelV4StreamResult {
  const { finishReason } = step(content);
  const parts: LanguageModelV4StreamPart[] = [{ type: "stream-start", warnings: [] }];
  for (const [index, part] of content.entries()) {
    if (part.type === "text") {
      const id = `text-${String(index)}`;
      parts.push(
        { type: "text-start", id },
        { type: "text-delta", id, delta: part.text },
        { type: "text-end", id },
      );
    } else if (part.type === "tool-call") {
      parts.push(part);
    } else {
      throw new Error(`the scripted model cannot stream a ${part.type} part`);
    }
  }
  parts.push({ type: "finish", finishReason, usage });
  return { stream: convertArrayToReadableStream(parts) };
}

/** A model that answers with each list of parts in turn, one list per step, in `generate` and in `stream` calls. */
export function scriptedModel(...steps: LanguageModelV4Content[][]) {
  return new MockLanguageModelV4({
    doGenerate: steps.map(step),
    doStream: steps.map(streamedStep),
  });
}
