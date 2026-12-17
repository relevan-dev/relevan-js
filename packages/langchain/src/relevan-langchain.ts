import type { RelevanServerClient } from "@relevan-dev/client/server";

import type { RelevanLangChainOptions } from "./types.js";

import { indexFrom, lazyClient } from "./client.js";
import { RelevanFeedbackHandler } from "./handler.js";
import { type Reporting, reporters } from "./report.js";
import { RelevanRetriever, type RelevanRetrieverFields } from "./retriever.js";
import { createSearchMemory } from "./search-memory.js";
import { type RelevanToolOptions, createTools } from "./tools.js";

/** The retriever, the tools, and the feedback of one Relevan index. */
export type RelevanLangChain = ReturnType<typeof createRelevanLangChain>;

/**
 * Creates the Relevan retriever and agent tools of one index, with feedback
 * on by default:
 *
 * - `handler` sends an `llm_judgment` for each result that an answer cites.
 *   `withFeedback(chain)` attaches it to a chain or an agent.
 * - `tools()` includes `relevan_feedback`, so the model judges each search.
 * - `reportClick()` and `reportConversion()` report what a person does.
 *
 * It reads `RELEVAN_API_KEY`, `RELEVAN_ORG`, `RELEVAN_INDEX`, and
 * `RELEVAN_API_URL` on the first request, unless the options set them.
 */
export function createRelevanLangChain(options: RelevanLangChainOptions = {}) {
  const { source } = options;
  const reporting: Reporting = {
    client: lazyClient(options),
    indexName: (named) => indexFrom(named ?? options.index),
    source: source === undefined ? {} : { source },
    memory: createSearchMemory(),
  };
  const { reportClick, reportConversion, reportSearchJudgment, reportCited } = reporters(reporting);
  const handler = new RelevanFeedbackHandler(reportCited);

  return {
    /** The index of the options, when they name one. */
    index: options.index,
    /** The server client. It is made on the first call. */
    client: (): RelevanServerClient => reporting.client(),
    /** The callback handler that judges the cited results. One handler serves every run. */
    handler,
    /**
     * A retriever over the index. Its options replace those of
     * `createRelevanLangChain`. Pass `sessionId` and `customerId` per
     * request, or let the `thread_id` of a LangGraph config name the session.
     */
    retriever: (fields: RelevanRetrieverFields = {}): RelevanRetriever =>
      new RelevanRetriever({ ...options, ...fields }, reporting),
    /**
     * The agent tools: `relevan_search` and `relevan_feedback`. The search
     * tool returns the results as JSON for the model, with the queryId, and as
     * Documents in the artifact of its ToolMessage.
     */
    tools: (toolOptions: RelevanToolOptions = {}) => {
      const { searchTool, feedbackTool } = createTools(
        { ...options, ...toolOptions },
        reporting,
        toolOptions,
      );
      const tools: [typeof searchTool, typeof feedbackTool] = [searchTool, feedbackTool];
      return tools;
    },
    /** A chain, a runnable, or an agent of `createAgent` that runs with `handler` in its callbacks. */
    withFeedback: <Configured>(runnable: {
      withConfig: (config: { callbacks: RelevanFeedbackHandler[] }) => Configured;
    }): Configured => runnable.withConfig({ callbacks: [handler] }),
    reportClick,
    reportConversion,
    reportSearchJudgment,
  };
}
