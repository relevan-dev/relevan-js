// Builds the Algolia results that InstantSearch renders from Relevan responses.

import type { SearchHit, SearchResponse } from "@relevan-dev/client";

import type { FilterValues } from "./backend.js";

import { type InstantSearchQuery, MAX_FROM } from "./algolia-request.js";

/** A highlighted or snippeted value, as InstantSearch reads it. */
export interface HighlightValue {
  value: string;
  matchLevel: "none" | "partial" | "full";
  matchedWords: string[];
  fullyHighlighted?: boolean;
}

/** One hit of an Algolia result. */
export interface AlgoliaHit {
  objectID: string;
  _highlightResult: Record<string, HighlightValue | HighlightValue[]>;
  _snippetResult?: Record<string, HighlightValue>;
  [attribute: string]: unknown;
}

/** One result of an Algolia multi-search, with the fields that InstantSearch reads. */
export interface AlgoliaResult {
  hits: AlgoliaHit[];
  nbHits: number;
  page: number;
  nbPages: number;
  hitsPerPage: number;
  processingTimeMS: number;
  exhaustiveNbHits: boolean;
  exhaustiveFacetsCount: boolean;
  query: string;
  params: string;
  index: string;
  facets: Record<string, Record<string, number>>;
  facets_stats: Record<string, { min: number; max: number; avg: number; sum: number }>;
  /** The queryId of the Relevan search. InstantSearch puts it on each hit as `__queryID`. */
  queryID?: string;
}

/** One result of a search for facet values. */
export interface AlgoliaFacetSearchResult {
  facetHits: { value: string; highlighted: string; count: number }[];
  exhaustiveFacetsCount: boolean;
  processingTimeMS: number;
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function termPattern(terms: readonly string[]): RegExp | undefined {
  const words = terms.filter((term) => term.trim().length > 0).map(escapeRegExp);
  if (words.length === 0) {
    return undefined;
  }
  return new RegExp(`(?<![\\p{L}\\p{N}])(${words.join("|")})(?![\\p{L}\\p{N}])`, "giu");
}

/** Wraps each matched term of the text in the highlight tags. */
function markText(
  text: string,
  pattern: RegExp | undefined,
  query: InstantSearchQuery,
): HighlightValue {
  if (pattern === undefined) {
    return { value: text, matchLevel: "none", matchedWords: [] };
  }
  const matched = new Set<string>();
  const value = text.replace(pattern, (word) => {
    matched.add(word.toLowerCase());
    return `${query.highlightPreTag}${word}${query.highlightPostTag}`;
  });
  return {
    value,
    matchLevel: matched.size === 0 ? "none" : "full",
    matchedWords: [...matched],
    fullyHighlighted: false,
  };
}

/** The words around the first match, at most `length` words. */
function snippet(
  highlight: HighlightValue,
  length: number,
  query: InstantSearchQuery,
): HighlightValue {
  const words = highlight.value.split(/\s+/).filter((word) => word.length > 0);
  if (words.length <= length) {
    return highlight;
  }
  const firstMatch = Math.max(
    0,
    words.findIndex((word) => word.includes(query.highlightPreTag)),
  );
  const start = Math.max(0, Math.min(firstMatch - Math.floor(length / 3), words.length - length));
  const end = start + length;
  const before = start > 0 ? query.snippetEllipsisText : "";
  const after = end < words.length ? query.snippetEllipsisText : "";
  return { ...highlight, value: `${before}${words.slice(start, end).join(" ")}${after}` };
}

function highlightAttributes(hit: SearchHit, query: InstantSearchQuery) {
  const pattern = termPattern(hit.matchedTerms);
  const highlights: AlgoliaHit["_highlightResult"] = {};
  for (const [attribute, value] of Object.entries(hit.document)) {
    if (typeof value === "string") {
      highlights[attribute] = markText(value, pattern, query);
    } else if (Array.isArray(value) && value.every((item) => typeof item === "string")) {
      highlights[attribute] = value.map((item: string) => markText(item, pattern, query));
    }
  }
  return highlights;
}

/** A Relevan hit as an Algolia hit: the document fields, `objectID`, and the highlights. */
export function algoliaHit(hit: SearchHit, query: InstantSearchQuery): AlgoliaHit {
  const highlights = highlightAttributes(hit, query);
  const snippets: Record<string, HighlightValue> = {};
  for (const [attribute, length] of query.snippets) {
    const highlight = highlights[attribute];
    if (highlight !== undefined && !Array.isArray(highlight)) {
      snippets[attribute] = snippet(highlight, length, query);
    }
  }
  return {
    ...hit.document,
    objectID: hit.id,
    _highlightResult: highlights,
    ...(query.snippets.size === 0 ? {} : { _snippetResult: snippets }),
  };
}

/** The facet counts and the min and max of the range facets that the query asks for. */
function facetsOf(query: InstantSearchQuery, values: FilterValues | undefined) {
  const facets: AlgoliaResult["facets"] = {};
  const stats: AlgoliaResult["facets_stats"] = {};
  if (values === undefined || query.facets === undefined) {
    return { facets, stats };
  }
  const wanted = (field: string) =>
    query.facets === "all" || (query.facets?.includes(field) ?? false);
  for (const [field, list] of Object.entries(values.fields)) {
    if (wanted(field)) {
      facets[field] = Object.fromEntries(
        list.values.map(({ value, count }) => [String(value), count]),
      );
    }
  }
  for (const [field, range] of Object.entries(values.ranges)) {
    if (wanted(field) && typeof range.min === "number" && typeof range.max === "number") {
      // The helper reads the stats of a facet only when the facet is in `facets`.
      facets[field] ??= {};
      stats[field] = { min: range.min, max: range.max, avg: (range.min + range.max) / 2, sum: 0 };
    }
  }
  return { facets, stats };
}

/** The number of pages that Relevan can serve: it pages through the top 500 results. */
function pageCount(totalHits: number, hitsPerPage: number): number {
  if (hitsPerPage === 0) {
    return 0;
  }
  return Math.min(Math.ceil(totalHits / hitsPerPage), Math.floor(MAX_FROM / hitsPerPage) + 1);
}

/** The Algolia result of one query, from its search response and its facet values. */
export function algoliaResult(
  query: InstantSearchQuery,
  response: SearchResponse | undefined,
  values: FilterValues | undefined,
): AlgoliaResult {
  const { facets, stats } = facetsOf(query, values);
  const totalHits =
    response?.searchContext.totalHits ?? (query.query.trim() === "" ? 0 : (values?.count ?? 0));
  return {
    hits: response?.results.map((hit) => algoliaHit(hit, query)) ?? [],
    nbHits: totalHits,
    page: query.page,
    nbPages: pageCount(totalHits, query.hitsPerPage),
    hitsPerPage: query.hitsPerPage,
    processingTimeMS: 0,
    exhaustiveNbHits: true,
    exhaustiveFacetsCount: true,
    query: query.query,
    params: "",
    index: query.indexName,
    facets,
    facets_stats: stats,
    ...(response === undefined ? {} : { queryID: response.searchContext.queryId }),
  };
}

function lower(text: string): string {
  return text.toLocaleLowerCase();
}

/** The values of one facet that contain the facet query, highlighted. */
export function facetSearchResult(
  query: InstantSearchQuery,
  values: FilterValues | undefined,
): AlgoliaFacetSearchResult {
  const search = query.facetSearch;
  const list = search === undefined ? undefined : values?.fields[search.facetName];
  if (search === undefined || list === undefined) {
    return { facetHits: [], exhaustiveFacetsCount: true, processingTimeMS: 0 };
  }
  const needle = lower(search.facetQuery.trim());
  const facetHits = list.values
    .map(({ value, count }) => ({ value: String(value), count }))
    .filter(({ value }) => needle === "" || lower(value).includes(needle))
    .slice(0, search.maxFacetHits)
    .map(({ value, count }) => {
      const at = lower(value).indexOf(needle);
      const highlighted =
        needle === "" || at < 0
          ? value
          : `${value.slice(0, at)}${query.highlightPreTag}${value.slice(at, at + needle.length)}${query.highlightPostTag}${value.slice(at + needle.length)}`;
      return { value, highlighted, count };
    });
  return { facetHits, exhaustiveFacetsCount: list.complete, processingTimeMS: 0 };
}
