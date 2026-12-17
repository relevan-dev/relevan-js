import type { ChatResult } from "@langchain/core/outputs";
import type { SearchHit } from "@relevan-dev/client/server";

import { BaseChatModel } from "@langchain/core/language_models/chat_models";
import { AIMessage, type BaseMessage } from "@langchain/core/messages";

export const API = "https://api.example.test";
export const FEEDBACK_URL = `${API}/v1-beta/acme/indexes/docs/feedback`;
export const SEARCH_URL = `${API}/v1/acme/indexes/docs/search`;

/** A queryId in the format of the API: an AWS trace id, far longer than a UUID. */
export const TRACE_QUERY_ID = `Root=1-6761a2f3-0123456789abcdef01234567;Parent=53995c3f42cd8ad8;Sampled=1;Lineage=1:${"a1b2c3d4".repeat(24)}`;

/** A search hit with the fields the API always sends. */
export function searchHit(id: string, document: Record<string, unknown>): SearchHit {
  return {
    id,
    score: 1,
    document,
    explanation: `matched ${id}`,
    matchedFields: ["title"],
    matchedTerms: ["key"],
  };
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
  options: { queryIds?: string[]; feedbackStatus?: number; titleField?: string } = {},
) {
  const calls: { url: string; headers: Record<string, string>; body: unknown }[] = [];
  const queryIds = [...(options.queryIds ?? ["q-1", "q-2", "q-3"])];
  const fetchMock = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    await Promise.resolve();
    const url = input instanceof Request ? input.url : input.toString();
    const headers = Object.fromEntries(new Headers(init?.headers).entries());
    const body = typeof init?.body === "string" ? init.body : "";
    const parsed: unknown = body === "" ? undefined : JSON.parse(body);
    calls.push({ url, headers, body: parsed });
    if (url.endsWith("/search")) {
      const sessionId =
        typeof parsed === "object" && parsed !== null && "sessionId" in parsed
          ? parsed.sessionId
          : "s-api";
      return jsonResponse({
        results: hits,
        searchContext: {
          queryId: queryIds.shift() ?? "q-x",
          sessionId,
          totalHits: hits.length,
          titleField: options.titleField ?? null,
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

/** The connection options of a test against `fakeRelevanApi`. */
export function connection(api: ReturnType<typeof fakeRelevanApi>) {
  return {
    apiBaseUrl: API,
    orgSlug: "acme",
    apiKey: "relevan_read_secret",
    index: "docs",
    fetch: api.fetch,
  };
}

/** The first item of a list, which a test expects to be there. */
export function first<T>(items: readonly T[]): T {
  const [item] = items;
  if (item === undefined) {
    throw new Error("the list is empty");
  }
  return item;
}

/** A chat model that answers each call with the next message of its script. It takes any tools. */
export class ScriptedChatModel extends BaseChatModel {
  readonly #script: AIMessage[];
  /** The messages of each call, for assertions. */
  readonly prompts: BaseMessage[][] = [];

  constructor(...script: AIMessage[]) {
    super({});
    this.#script = [...script];
  }

  // oxlint-disable-next-line eslint/class-methods-use-this -- LangChain reads the type from an instance method
  override _llmType(): string {
    return "scripted";
  }

  override bindTools(): this {
    return this;
  }

  override async _generate(messages: BaseMessage[]): Promise<ChatResult> {
    await Promise.resolve();
    this.prompts.push(messages);
    const message = this.#script.shift() ?? new AIMessage("The script has ended.");
    return {
      generations: [{ message, text: typeof message.content === "string" ? message.content : "" }],
    };
  }
}

/** An AI message that calls one tool. */
export function callTool(
  name: string,
  args: Record<string, unknown>,
  id = `call-${name}`,
): AIMessage {
  return new AIMessage({ content: "", tool_calls: [{ id, name, args, type: "tool_call" }] });
}
