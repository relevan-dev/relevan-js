import type { FeedbackSource, RelevanServerClient, SearchFilter } from "@relevan-dev/client/server";
import type { Tool, ToolSet } from "ai";

import type { GenerationResult } from "./citations.js";
import type { RelevanConnectionOptions } from "./client.js";
import type { ResultOptions } from "./results.js";
import type { RelevanSearchOutput } from "./search-output.js";
import type { FeedbackContext } from "./shared.js";

/** The options of `createRelevanAI`. */
export interface RelevanAIOptions extends RelevanConnectionOptions, ResultOptions {
  /** The index to search. Defaults to `RELEVAN_INDEX`. */
  index?: string;
  /** The number of results of a search, 1 to 50. The model can ask for fewer. Defaults to 5. */
  size?: number;
  /** Filters that every search applies, such as the language of the reader. The model cannot change them. */
  filters?: SearchFilter[];
  /** The one partition to search, for an index with a partition field, such as the tenant of the reader. */
  partition?: string;
  /** The description of the search tool, which tells the model when to search. */
  description?: string;
  /** `eval` marks every event of a test run, so it stays out of production feedback. Defaults to `production`. */
  source?: FeedbackSource;
}

/** The input of the search tool. */
export interface RelevanSearchInput {
  query: string;
  size?: number;
}

/** The input of the feedback tool. */
export interface RelevanFeedbackInput {
  queryId: string;
  grade: 0 | 1 | 2;
  results?: { id: string; grade: 0 | 1 | 2 }[];
  description?: string;
}

/** The output of the feedback tool. */
export interface RelevanFeedbackOutput {
  recorded: boolean;
  message: string;
}

/** The tools of one request. It extends `ToolSet`, so `streamText` and Mastra take it as is. */
export interface RelevanTools extends ToolSet {
  /** Searches the index. Its output keeps the queryId with the results. */
  relevanSearch: Tool<RelevanSearchInput, RelevanSearchOutput>;
  /** Lets the model judge each search once: a `search_judgment`. */
  relevanFeedback: Tool<RelevanFeedbackInput, RelevanFeedbackOutput>;
}

/**
 * Where a click or a conversion finds its search: an explicit `queryId`, or
 * the search tool outputs in `messages`, the messages of the conversation.
 */
export interface AttributionSource extends FeedbackContext {
  /** The index. Defaults to the index of the search that returned `objectId`, then the index of `createRelevanAI`. */
  index?: string;
  /** The search that led to the event. */
  queryId?: string;
  /** The 0-based position of the result in that search. */
  position?: number;
  /** The model messages or the UI messages of the conversation. The last search that returned `objectId` gives the queryId and the position. */
  messages?: readonly unknown[];
}

/** A click of a person on a result that the answer showed, such as a cited link. */
export interface RelevanClickEvent extends AttributionSource {
  objectId: string;
}

/** A conversion: the outcome that the product exists for, such as a signup, a purchase, or a solved ticket. */
export interface RelevanConversionEvent extends AttributionSource {
  /** A short name of the conversion, such as `signup`. */
  label?: string;
  /** The result that converted. */
  objectId?: string;
}

/** The options of `withConversion`. */
export interface WithConversionOptions<INPUT, OUTPUT> extends FeedbackContext {
  /** A short name of the conversion, such as `purchase` or `booking`. */
  label: string;
  /** The result that the tool call converted, such as the product id in its input. */
  objectId?: (input: INPUT, output: Awaited<OUTPUT>) => string | undefined;
  /** Whether the call succeeded. Defaults to every call that does not throw. */
  when?: (output: Awaited<OUTPUT>) => boolean;
  /** The index. Defaults to the index of the search that returned the object. */
  index?: string;
}

/** Relevan for one index, for the Vercel AI SDK and Mastra. */
export interface RelevanAI {
  /** The index that the tools search, or undefined until the first call reads `RELEVAN_INDEX`. */
  readonly index: string | undefined;
  /** The server client. It is made on the first call. */
  client: () => RelevanServerClient;
  /**
   * The tools of one request: `relevanSearch` and `relevanFeedback`. Pass the
   * chat id as `sessionId`, so the conversions of the chat find its searches.
   */
  tools: (context?: FeedbackContext) => RelevanTools;
  /**
   * The end callback of a generation. Pass it as `onEnd` (or `onFinish`) of
   * `streamText`, `generateText`, or `ToolLoopAgent`, or as `onFinish` of a
   * Mastra agent call. For each search result that the answer cites, it sends
   * an `llm_judgment` with grade 2. It never throws.
   */
  onEnd: (result: GenerationResult) => Promise<void>;
  /** Reports a click of a person on a result. It never throws, and resolves to false when Relevan did not take it. */
  reportClick: (event: RelevanClickEvent) => Promise<boolean>;
  /** Reports a conversion. It never throws, and resolves to false when Relevan did not take it. */
  reportConversion: (event: RelevanConversionEvent) => Promise<boolean>;
  /** Wraps a tool so that each successful call reports a conversion, such as a `placeOrder` tool. */
  withConversion: <INPUT, OUTPUT>(
    tool: Tool<INPUT, OUTPUT>,
    options: WithConversionOptions<INPUT, OUTPUT>,
  ) => Tool<INPUT, OUTPUT>;
}
