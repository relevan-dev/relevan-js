import type { ClickEvent } from "./types.js";

import {
  type RelevanSearchClient,
  type RelevanSearchClientOptions,
  type SearchSession,
  createSearchClient,
} from "./search-client.js";

/** A click on a result of an answer. */
export interface AskClickEvent extends ClickEvent {
  /** The `indexName` of the result. The click goes to the feedback route of this index. Defaults to the index of the client. */
  indexName?: string;
}

/**
 * The `trackClick` of the Ask AI client. An answer can cite the other indexes
 * that the Ask AI setting of its index lists, so each click goes to the
 * feedback route of the index of its result. The publishable key stays the
 * one of the client: the API takes it for a source of its index.
 */
export function createAskTrackClick(
  options: RelevanSearchClientOptions,
  session: SearchSession | undefined,
): (event: AskClickEvent) => Promise<void> {
  const clients = new Map<string, RelevanSearchClient>();

  function clientOf(indexName: string): RelevanSearchClient {
    let client = clients.get(indexName);
    if (client === undefined) {
      client = createSearchClient({ ...options, indexName }, session);
      clients.set(indexName, client);
    }
    return client;
  }

  return async (event) => {
    const { indexName = options.indexName, ...click } = event;
    await clientOf(indexName).trackClick(click);
  };
}
