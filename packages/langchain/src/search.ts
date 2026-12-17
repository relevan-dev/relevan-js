// One Relevan search, shared by the retriever and the search tool.

import type { Reporting } from "./report.js";
import type { RelevanLangChainOptions } from "./types.js";

import { type RelevanDocument, referenceOf, toDocuments } from "./documents.js";
import { type FeedbackContext, contextFields } from "./shared.js";

/** The most documents that one search returns. */
export const MAX_K = 100;
/** The documents of a search when the options do not say. */
export const DEFAULT_K = 4;

/** The number of documents of a search, checked against the bounds of the API. */
export function checkedK(k: number | undefined): number {
  const value = k ?? DEFAULT_K;
  if (!Number.isInteger(value) || value < 1 || value > MAX_K) {
    throw new RangeError(`k must be an integer from 1 to ${String(MAX_K)}, got ${String(k)}`);
  }
  return value;
}

export interface SearchResult {
  index: string;
  queryId: string;
  sessionId: string;
  totalHits: number;
  documents: RelevanDocument[];
}

/** Searches the index of the options and returns the results as Documents, with the search remembered for the session. */
export async function search(
  query: string,
  request: { k: number; context: FeedbackContext; signal?: AbortSignal | undefined },
  options: RelevanLangChainOptions,
  { client, indexName, memory }: Reporting,
): Promise<SearchResult> {
  const index = indexName();
  const relevan = client();
  const response = await relevan.search(
    index,
    {
      query,
      size: request.k,
      ...(options.filters ? { filters: options.filters } : {}),
      ...(options.partition === undefined ? {} : { partition: options.partition }),
      ...contextFields(request.context),
    },
    request.signal ? { signal: request.signal } : {},
  );
  const documents = toDocuments(response, { index, orgId: relevan.orgSlug }, options);
  const { queryId, sessionId, totalHits } = response.searchContext;
  memory.remember(sessionId, documents.map(referenceOf));
  return { index, queryId, sessionId, totalHits, documents };
}
