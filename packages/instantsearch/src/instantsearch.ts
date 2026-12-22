import {
  type RelevanClient,
  type RelevanClientOptions,
  createRelevanClient,
} from "@relevan-dev/client";

import type { AlgoliaFacetSearchResult, AlgoliaResult } from "./algolia-response.js";
import type { MultiSearchAnswer } from "./backend.js";
import type { ConversionFeedback, FeedbackSink } from "./feedback.js";

import { recordAttributions } from "./attribution.js";
import { type RelevanInsightsClient, createInsightsClient } from "./insights.js";
import { INTEGRATION_HEADER_VALUE } from "./integration.js";
import { clientTransport, endpointTransport } from "./transport.js";

/** Server mode: search and feedback go through the handler of `@relevan-dev/instantsearch/server`. */
export interface EndpointOptions {
  /** The URL of the route that serves the handler, such as `/api/relevan`. */
  endpoint: string;
  /** The fetch function. Defaults to the global `fetch`. */
  fetch?: typeof fetch;
}

/** Browser mode: a client of `@relevan-dev/client` with a publishable key. */
export interface ClientOptions {
  client: RelevanClient;
}

/** The options of `createRelevanInstantSearch`. */
export type RelevanInstantSearchOptions = (
  | EndpointOptions
  | ClientOptions
  | RelevanClientOptions
) & {
  /** Gets each warning, such as an InstantSearch parameter that Relevan cannot apply. Defaults to `console.warn`. */
  onWarning?: (message: string) => void;
  /**
   * With a publishable key: while the reader types, the milliseconds that a
   * search waits after its results before it asks for facet counts. A newer
   * search in that time skips the call. Defaults to 150. Set 0 to ask on
   * every search. In server mode, set it on the handler instead.
   */
  facetDebounceMs?: number;
};

/** A conversion to report, such as a purchase, a signup, or a download. */
export interface ReportConversionInput {
  /** The id of the result that converted. The adapter finds the search that showed it. */
  objectId?: string;
  /** A short name of the conversion, such as `signup`. */
  label?: string;
  /** The queryId of the search, when the page knows it. */
  queryId?: string;
  /** The index of the result. Defaults to the index of the last search. */
  indexName?: string;
  /** With a publishable key, a conversion is sent as a purchase: its order id, line value, and currency. */
  orderId?: string;
  value?: number;
  currency?: string;
  quantity?: number;
}

/** The `searchClient` of InstantSearch. */
export interface RelevanSearchClient {
  search(requests: unknown): Promise<{ results: (AlgoliaResult | AlgoliaFacetSearchResult)[] }>;
  clearCache(): Promise<void>;
  addAlgoliaAgent(segment: string): void;
}

/** What `createRelevanInstantSearch` returns. */
export interface RelevanInstantSearch {
  /** Pass as `searchClient` to InstantSearch. */
  searchClient: RelevanSearchClient;
  /** Pass as `insights` to InstantSearch. It turns InstantSearch click and conversion events into Relevan feedback. */
  insights: { insightsClient: RelevanInsightsClient };
  /** Reports a conversion of a result. It finds the search that showed the result. It never throws. */
  reportConversion(event: ReportConversionInput): void;
}

function warnOnce(onWarning: ((message: string) => void) | undefined) {
  const seen = new Set<string>();
  return (message: string) => {
    if (seen.has(message)) {
      return;
    }
    seen.add(message);
    (onWarning ?? console.warn)(`[relevan/instantsearch] ${message}`);
  };
}

/** Ties each hit of each result to its queryId and absolute position. */
function recordResults(results: MultiSearchAnswer["results"]): void {
  for (const result of results) {
    if (!("hits" in result) || result.queryID === undefined) {
      continue;
    }
    const { queryID, page, hitsPerPage } = result;
    recordAttributions(
      result.index,
      result.hits.map((hit, index) => ({
        objectId: hit.objectID,
        attribution: { queryId: queryID, position: page * hitsPerPage + index },
      })),
    );
  }
}

function transportOf(options: RelevanInstantSearchOptions, warn: (message: string) => void) {
  if ("endpoint" in options) {
    return endpointTransport(options);
  }
  if ("client" in options) {
    return clientTransport(options.client, warn, options.facetDebounceMs);
  }
  const client = createRelevanClient({
    integration: INTEGRATION_HEADER_VALUE,
    collect: true,
    ...options,
  });
  return clientTransport(client, warn, options.facetDebounceMs);
}

function initialIndexName(options: RelevanInstantSearchOptions): string | undefined {
  if ("client" in options) {
    return options.client.location.indexName;
  }
  return "indexName" in options ? options.indexName : undefined;
}

/**
 * Creates the `searchClient` and the `insights` option of InstantSearch for a
 * Relevan index. Pass both to InstantSearch.js, React InstantSearch, or Vue
 * InstantSearch. Clicks and conversions on the hits go to Relevan as feedback
 * with the queryId of their search, with no other code.
 *
 * With `endpoint`, search and feedback go through the server handler of
 * `@relevan-dev/instantsearch/server`, which uses a secret key, and feedback
 * is stored as production feedback. With a publishable key, the browser calls
 * the public routes of Relevan itself, and feedback is stored at the low tier.
 */
export function createRelevanInstantSearch(
  options: RelevanInstantSearchOptions,
): RelevanInstantSearch {
  const warn = warnOnce(options.onWarning);
  const transport = transportOf(options, warn);
  const sink: FeedbackSink = transport.sink;
  let lastIndexName = initialIndexName(options);

  async function search(requests: unknown) {
    const answer = await transport.search(requests);
    recordResults(answer.results);
    const first = answer.results.find((result): result is AlgoliaResult => "hits" in result);
    lastIndexName = first?.index ?? lastIndexName;
    return { results: answer.results };
  }

  function reportConversion(event: ReportConversionInput): void {
    const indexName = event.indexName ?? lastIndexName;
    if (indexName === undefined) {
      warn("reportConversion needs an indexName before the first search.");
      return;
    }
    const conversion: ConversionFeedback = { kind: "conversion", ...event };
    sink.conversion(indexName, conversion);
  }

  return {
    searchClient: {
      search,
      clearCache: async () => {
        // The adapter keeps no cache.
      },
      addAlgoliaAgent: () => {
        // InstantSearch adds its user agent. Relevan reads the integration header instead.
      },
    },
    insights: { insightsClient: createInsightsClient(sink) },
    reportConversion,
  };
}
