import type { CallbackManagerForRetrieverRun } from "@langchain/core/callbacks/manager";
import type { DocumentInterface } from "@langchain/core/documents";

import { BaseRetriever, type BaseRetrieverInput } from "@langchain/core/retrievers";
import { type RunnableConfig, ensureConfig } from "@langchain/core/runnables";
// oxlint-disable-next-line import/no-nodejs-modules -- LangChain JS runs its own context on AsyncLocalStorage, so every runtime that runs it has the module
import { AsyncLocalStorage } from "node:async_hooks";

import type { RelevanDocument, RelevanDocumentMetadata } from "./documents.js";
import type { Reporting } from "./report.js";
import type { RelevanLangChainOptions } from "./types.js";

import { type RelevanConnectionOptions, indexFrom, lazyClient } from "./client.js";
import { createSearchMemory } from "./search-memory.js";
import { checkedK, search } from "./search.js";
import { type FeedbackContext, sessionOf } from "./shared.js";

/** The fields of `new RelevanRetriever()`. */
export interface RelevanRetrieverInput
  extends RelevanLangChainOptions, FeedbackContext, BaseRetrieverInput {}

/** The fields of a retriever of `createRelevanLangChain`, which shares the connection and the index of its options. */
export type RelevanRetrieverFields = Omit<
  RelevanRetrieverInput,
  keyof RelevanConnectionOptions | "index" | "source"
>;

/** The session of the search that runs in the current call of `invoke`. */
const runSession = new AsyncLocalStorage<string | undefined>();

/** The reporting of a retriever that was made on its own, not by `createRelevanLangChain`. */
function ownReporting(fields: RelevanRetrieverInput): Reporting {
  const { source } = fields;
  return {
    client: lazyClient(fields),
    indexName: (named) => indexFrom(named ?? fields.index),
    source: source === undefined ? {} : { source },
    memory: createSearchMemory(),
  };
}

/**
 * A LangChain retriever over a Relevan index. Each Document carries the
 * queryId of its search and its position in `metadata` (`query_id`,
 * `position`, `id`, `session_id`, `index`), the same keys as the Python
 * retriever of `langchain-relevan`. The feedback handler of
 * `createRelevanLangChain` reads them to judge the documents that an answer cites.
 *
 * The session of each search is `sessionId`, else the `thread_id` of the
 * LangGraph config, else a new one from Relevan.
 */
export class RelevanRetriever extends BaseRetriever<RelevanDocumentMetadata> {
  static override lc_name(): string {
    return "RelevanRetriever";
  }

  override lc_namespace = ["relevan", "retrievers"];

  readonly k: number;

  readonly #options: RelevanRetrieverInput;
  readonly #reporting: Reporting;

  constructor(fields: RelevanRetrieverInput = {}, reporting?: Reporting) {
    super(fields);
    this.k = checkedK(fields.k);
    this.#options = fields;
    this.#reporting = reporting ?? ownReporting(fields);
  }

  override async invoke(
    input: string,
    options?: RunnableConfig,
  ): Promise<DocumentInterface<RelevanDocumentMetadata>[]> {
    const sessionId = sessionOf(this.#options.sessionId, ensureConfig(options));
    return runSession.run(sessionId, async () => super.invoke(input, options));
  }

  override async _getRelevantDocuments(
    query: string,
    _runManager?: CallbackManagerForRetrieverRun,
  ): Promise<RelevanDocument[]> {
    const sessionId = runSession.getStore();
    const { customerId } = this.#options;
    const { documents } = await search(
      query,
      {
        k: this.k,
        context: {
          ...(sessionId === undefined ? {} : { sessionId }),
          ...(customerId === undefined ? {} : { customerId }),
        },
      },
      this.#options,
      this.#reporting,
    );
    return documents;
  }
}
