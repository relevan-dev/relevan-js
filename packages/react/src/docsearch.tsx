import type { ReactElement, ReactNode } from "react";

import type { RelevanClient } from "./client.js";
import type { SearchHit, SearchRequest } from "./types.js";

import {
  type DocSearchMappingOptions,
  type RelevanDocSearchHit,
  mapHitToDocSearch,
} from "./docsearch-hit.js";
import { PoweredByRelevan } from "./powered-by.js";
import { DEFAULT_DEBOUNCE_MS } from "./search-defaults.js";

/** The options of `relevanDocSearchProps`. */
export interface RelevanDocSearchOptions extends DocSearchMappingOptions {
  /** The client from `createRelevanClient`. */
  client: RelevanClient;
  /**
   * Replaces the default mapping. Return undefined to leave a hit out. Call
   * `mapHitToDocSearch` to start from the default mapping.
   */
  mapHit?: (hit: SearchHit) => RelevanDocSearchHit | undefined;
  /** The filters and the mode of each search. */
  request?: Pick<SearchRequest, "filters" | "mode">;
  /**
   * The wait after the last keystroke before a search, in milliseconds. DocSearch
   * searches on each keystroke, so the wait saves requests. Defaults to 150.
   */
  debounceMs?: number;
  /** Opens a URL when the reader presses Enter on a result. Defaults to `window.location.assign`. */
  navigate?: (url: string) => void;
  /** Adds a "Powered by Relevan" mark to the modal footer, through `footerAction`. Off by default. */
  poweredBy?: boolean;
}

/** A DocSearch hit, as `hitComponent` and `navigator` get it. */
export interface DocSearchSelectedHit {
  objectID: string;
  url: string;
}

/** The props of a DocSearch result link. */
export interface DocSearchHitComponentProps {
  hit: DocSearchSelectedHit;
  children: ReactNode;
}

interface NavigateParams {
  itemUrl: string;
  item: DocSearchSelectedHit;
}

/** The props to spread on `<DocSearch>`. */
export interface RelevanDocSearchProps {
  /** A placeholder. DocSearch requires it, and the adapter does not call Algolia. */
  appId: string;
  /** A placeholder. DocSearch requires it, and the adapter does not call Algolia. */
  apiKey: string;
  indices: string[];
  transformSearchClient: <T extends object>(searchClient: T) => T;
  hitComponent: (props: DocSearchHitComponentProps) => ReactElement;
  navigator: {
    navigate: (params: NavigateParams) => void;
    navigateNewTab: (params: NavigateParams) => void;
    navigateNewWindow: (params: NavigateParams) => void;
  };
  /** The "Powered by Relevan" mark, when the `poweredBy` option is on. */
  footerAction?: ReactNode;
}

/** One request of the Algolia multi-search that DocSearch sends. */
interface AlgoliaRequest {
  indexName: string;
  query: string;
  hitsPerPage: number | undefined;
  isFacetRequest: boolean;
}

const DEFAULT_HITS_PER_PAGE = 20;
const MAX_SIZE = 100;
const PLACEHOLDER_INDEX = "relevan";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function readRequest(value: unknown): AlgoliaRequest | undefined {
  if (!isRecord(value)) {
    return undefined;
  }
  // DocSearch 4 and 5 put the parameters at the top level. A legacy request nests them in `params`.
  const params = isRecord(value["params"]) ? { ...value, ...value["params"] } : value;
  const { hitsPerPage, query } = params;
  return {
    indexName: typeof value["indexName"] === "string" ? value["indexName"] : PLACEHOLDER_INDEX,
    query: typeof query === "string" ? query : "",
    hitsPerPage: typeof hitsPerPage === "number" ? hitsPerPage : undefined,
    isFacetRequest: params["type"] === "facet",
  };
}

/** Reads the requests of `search({ requests })` (algoliasearch 5) and of `search([...])` (legacy). */
function readRequests(params: unknown): AlgoliaRequest[] {
  const list = isRecord(params) && Array.isArray(params["requests"]) ? params["requests"] : params;
  if (!Array.isArray(list)) {
    return [];
  }
  return list.flatMap((item: unknown) => readRequest(item) ?? []);
}

function hitsResult(
  request: AlgoliaRequest,
  hits: RelevanDocSearchHit[],
  context: { totalHits: number; queryId: string | undefined },
) {
  return {
    hits,
    nbHits: context.totalHits,
    page: 0,
    nbPages: 1,
    hitsPerPage: request.hitsPerPage ?? DEFAULT_HITS_PER_PAGE,
    processingTimeMS: 0,
    exhaustiveNbHits: true,
    query: request.query,
    params: "",
    index: request.indexName,
    ...(context.queryId === undefined ? {} : { queryID: context.queryId }),
  };
}

function emptyResult(request: AlgoliaRequest) {
  if (request.isFacetRequest) {
    return { facetHits: [], exhaustiveFacetsCount: true, processingTimeMS: 0 };
  }
  return hitsResult(request, [], { totalHits: 0, queryId: undefined });
}

/** The answer to one DocSearch multi-search: one result for each request. */
interface SearchAnswer {
  results: ReturnType<typeof emptyResult>[];
}

async function wait(milliseconds: number): Promise<void> {
  // oxlint-disable-next-line promise/avoid-new -- setTimeout has no promise form in the browser
  await new Promise((resolve) => {
    setTimeout(resolve, milliseconds);
  });
}

interface ShownSearch {
  queryId: string;
  positions: Map<string, number>;
}

/**
 * The Algolia `search` function that answers DocSearch from Relevan, and the
 * shown search that a selection belongs to.
 */
function createAlgoliaSearch(options: RelevanDocSearchOptions) {
  const { client, debounceMs = DEFAULT_DEBOUNCE_MS } = options;
  const mapHit = options.mapHit ?? ((hit: SearchHit) => mapHitToDocSearch(hit, options));
  let lastCall = 0;
  let newest: Promise<SearchAnswer> = Promise.resolve({ results: [] });
  let shown: ShownSearch | undefined;

  async function searchOne(request: AlgoliaRequest) {
    if (request.isFacetRequest || request.query.trim().length === 0) {
      return emptyResult(request);
    }
    const size = Math.min(request.hitsPerPage ?? DEFAULT_HITS_PER_PAGE, MAX_SIZE);
    const response = await client.search({ ...options.request, query: request.query, size });
    const { queryId, totalHits } = response.searchContext;
    const positions = new Map<string, number>();
    const hits = response.results.flatMap((hit, position) => {
      const mapped = mapHit(hit);
      if (mapped === undefined) {
        return [];
      }
      positions.set(mapped.objectID, position);
      return [mapped];
    });
    return { result: hitsResult(request, hits, { totalHits, queryId }), queryId, positions };
  }

  async function run(call: number, requests: AlgoliaRequest[]): Promise<SearchAnswer> {
    if (debounceMs > 0) {
      await wait(debounceMs);
    }
    if (call !== lastCall) {
      // A newer keystroke replaced this search. An empty answer would show
      // "No results" until the newest search answers, so it gives the newest answer.
      return newestAnswer();
    }
    const answers = await Promise.all(requests.map(searchOne));
    for (const answer of answers) {
      if ("result" in answer && call === lastCall) {
        shown = { queryId: answer.queryId, positions: answer.positions };
      }
    }
    return { results: answers.map((answer) => ("result" in answer ? answer.result : answer)) };
  }

  /** The answer of the newest search, after any search that replaces it while it waits. */
  async function newestAnswer(): Promise<SearchAnswer> {
    let current = newest;
    for (;;) {
      // oxlint-disable-next-line eslint/no-await-in-loop -- each newer search replaces the one before it
      const answer = await current;
      if (current === newest) {
        return answer;
      }
      current = newest;
    }
  }

  async function search(params: unknown): Promise<SearchAnswer> {
    lastCall += 1;
    const answer = run(lastCall, readRequests(params));
    newest = answer;
    return answer;
  }

  /** The click for a selected hit, or undefined when the hit is not in the shown search. */
  function clickOf(hit: DocSearchSelectedHit) {
    // A recent or favorite search that DocSearch stored has no snippet. It is not a result of the shown search.
    const position = "_snippetResult" in hit ? shown?.positions.get(hit.objectID) : undefined;
    return shown === undefined || position === undefined
      ? undefined
      : { queryId: shown.queryId, objectId: hit.objectID, position };
  }

  return { search, clickOf };
}

/**
 * The props that make `<DocSearch>` from `@docsearch/react` search a Relevan
 * index. `transformSearchClient` answers the Algolia searches of DocSearch from
 * Relevan. `hitComponent` (a click) and `navigator` (Enter) send a click with the
 * queryId and the 0-based position of the result in the Relevan response.
 *
 * Create the props once, outside the render or in `useMemo`. DocSearch makes a
 * new search client each time `transformSearchClient` changes.
 */
export function relevanDocSearchProps(options: RelevanDocSearchOptions): RelevanDocSearchProps {
  const { client } = options;
  const { search, clickOf } = createAlgoliaSearch(options);
  const navigate =
    options.navigate ??
    ((url: string) => {
      window.location.assign(url);
    });

  function select(hit: DocSearchSelectedHit) {
    const click = clickOf(hit);
    if (click !== undefined) {
      void client.trackClick(click);
    }
  }

  function openInNewTab({ itemUrl, item }: NavigateParams) {
    select(item);
    window.open(itemUrl, "_blank", "noopener");
  }

  function HitLink({ hit, children }: DocSearchHitComponentProps) {
    return (
      <a
        href={hit.url}
        onClick={() => {
          select(hit);
        }}
      >
        {children}
      </a>
    );
  }

  return {
    appId: "relevan",
    apiKey: "relevan", // pragma: allowlist secret
    indices: [PLACEHOLDER_INDEX],
    transformSearchClient: (searchClient) => ({ ...searchClient, search }),
    hitComponent: HitLink,
    navigator: {
      navigate: ({ itemUrl, item }) => {
        select(item);
        navigate(itemUrl);
      },
      navigateNewTab: openInNewTab,
      navigateNewWindow: openInNewTab,
    },
    ...(options.poweredBy === true ? { footerAction: <PoweredByRelevan /> } : {}),
  };
}
