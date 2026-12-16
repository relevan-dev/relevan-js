// Reads the Algolia multi-search requests that InstantSearch sends, and turns
// each one into the parts of a Relevan search and filter-values request.

import type { RangeFilter, SearchFilter, TermFilter, TermsFilter } from "@relevan-dev/client";

/** The most results that one Relevan search returns. */
export const MAX_SIZE = 100;

/** The highest `from` of a Relevan search: it pages through the top 500 results. */
export const MAX_FROM = 500;

const DEFAULT_HITS_PER_PAGE = 20;
const DEFAULT_MAX_VALUES_PER_FACET = 10;
const DEFAULT_SNIPPET_WORDS = 10;

/** A search for the values of one facet, from a searchable refinement list. */
export interface FacetSearch {
  facetName: string;
  facetQuery: string;
  maxFacetHits: number;
}

/** One InstantSearch request, read into the terms of Relevan. */
export interface InstantSearchQuery {
  /** The Algolia index name. The adapter searches the Relevan index of the same name. */
  indexName: string;
  query: string;
  page: number;
  hitsPerPage: number;
  /** The `facetFilters` and `numericFilters` as Relevan filters. */
  filters: SearchFilter[];
  /** The facets to count: a list, every facet (`*`), or none. */
  facets: string[] | "all" | undefined;
  maxValuesPerFacet: number;
  highlightPreTag: string;
  highlightPostTag: string;
  /** The snippet length in words of each attribute in `attributesToSnippet`. */
  snippets: Map<string, number>;
  snippetEllipsisText: string;
  /** Set for a search for facet values. */
  facetSearch?: FacetSearch;
  /** The parameters that Relevan cannot apply, such as a negated facet filter. */
  unsupported: string[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isUnknownArray(value: unknown): value is unknown[] {
  return Array.isArray(value);
}

function numberParam(value: unknown, fallback: number): number {
  const parsed = typeof value === "string" ? Number(value) : value;
  return typeof parsed === "number" && Number.isFinite(parsed) && parsed >= 0
    ? Math.floor(parsed)
    : fallback;
}

/** A parameter that algoliasearch may send as a JSON string, such as `["brand"]`. */
function arrayParam(value: unknown): unknown[] | undefined {
  if (typeof value === "string") {
    try {
      const parsed: unknown = JSON.parse(value);
      return isUnknownArray(parsed) ? parsed : [value];
    } catch {
      return [value];
    }
  }
  return Array.isArray(value) ? value : undefined;
}

/** A facet value in a filter. Algolia sends booleans as `true` and `false`. */
function filterValue(raw: string): string | boolean {
  // InstantSearch escapes a value that starts with a dash, which would read as a negation.
  const value = raw.startsWith("\\-") ? raw.slice(1) : raw;
  if (value === "true" || value === "false") {
    return value === "true";
  }
  return value;
}

/** Splits `attribute:value` at its first colon. */
function splitFacetFilter(text: string): { field: string; value: string | boolean } | undefined {
  const colon = text.indexOf(":");
  if (colon <= 0 || text.startsWith("-")) {
    return undefined;
  }
  return { field: text.slice(0, colon), value: filterValue(text.slice(colon + 1)) };
}

/** One group of `facetFilters`: a filter, or an OR of values of one attribute. */
function facetGroupFilter(group: unknown): TermFilter | TermsFilter | undefined {
  const items = Array.isArray(group) ? group : [group];
  const parsed = items.map((item) =>
    typeof item === "string" ? splitFacetFilter(item) : undefined,
  );
  const first = parsed[0];
  if (
    first === undefined ||
    parsed.some((item) => item === undefined || item.field !== first.field)
  ) {
    return undefined;
  }
  if (parsed.length === 1) {
    return { field: first.field, value: first.value };
  }
  return {
    field: first.field,
    values: parsed.flatMap((item) => (item === undefined ? [] : [item.value])),
  };
}

function readFacetFilters(value: unknown, unsupported: string[]): SearchFilter[] {
  const groups = typeof value === "string" ? [value] : (arrayParam(value) ?? []);
  return groups.flatMap((group) => {
    const filter = facetGroupFilter(group);
    if (filter === undefined) {
      unsupported.push(`facetFilters ${JSON.stringify(group)}`);
      return [];
    }
    return [filter];
  });
}

const NUMERIC_COMPARISON = /^\s*(.+?)\s*(<=|>=|!=|<|>|=)\s*(\S+)\s*$/;
const NUMERIC_RANGE = /^\s*(.+?)\s*:\s*(\S+)\s+TO\s+(\S+)\s*$/;

interface Bounds {
  gte?: number;
  lte?: number;
  equals?: number;
}

/** Reads one numeric filter into the bounds of its attribute. A strict bound is kept as inclusive. */
function addNumericFilter(text: string, bounds: Map<string, Bounds>): boolean {
  const range = NUMERIC_RANGE.exec(text);
  if (range !== null) {
    const [, field = "", lower, upper] = range;
    const gte = Number(lower);
    const lte = Number(upper);
    if (!Number.isFinite(gte) || !Number.isFinite(lte)) {
      return false;
    }
    bounds.set(field, { ...bounds.get(field), gte, lte });
    return true;
  }
  const comparison = NUMERIC_COMPARISON.exec(text);
  if (comparison === null) {
    return false;
  }
  const [, field = "", operator, rawValue] = comparison;
  const number = Number(rawValue);
  if (!Number.isFinite(number) || operator === "!=") {
    return false;
  }
  const current = bounds.get(field) ?? {};
  if (operator === "=") {
    bounds.set(field, { ...current, equals: number });
  } else if (operator === ">" || operator === ">=") {
    bounds.set(field, { ...current, gte: Math.max(number, current.gte ?? number) });
  } else {
    bounds.set(field, { ...current, lte: Math.min(number, current.lte ?? number) });
  }
  return true;
}

function readNumericFilters(value: unknown, unsupported: string[]): SearchFilter[] {
  const items = typeof value === "string" ? [value] : (arrayParam(value) ?? []);
  const bounds = new Map<string, Bounds>();
  for (const item of items) {
    // An OR of numeric filters has no Relevan form, except a group of one.
    const text: unknown = isUnknownArray(item) && item.length === 1 ? item[0] : item;
    if (typeof text !== "string" || !addNumericFilter(text, bounds)) {
      unsupported.push(`numericFilters ${JSON.stringify(item)}`);
    }
  }
  return [...bounds].flatMap(([field, { gte, lte, equals }]): SearchFilter[] => {
    const filters: SearchFilter[] = [];
    if (equals !== undefined) {
      filters.push({ field, value: equals });
    }
    if (gte !== undefined || lte !== undefined) {
      const range: RangeFilter = {
        field,
        ...(gte === undefined ? {} : { gte }),
        ...(lte === undefined ? {} : { lte }),
      };
      filters.push(range);
    }
    return filters;
  });
}

function readFacets(value: unknown): InstantSearchQuery["facets"] {
  const list = arrayParam(value)?.filter((item): item is string => typeof item === "string");
  if (list === undefined || list.length === 0) {
    return undefined;
  }
  return list.includes("*") ? "all" : list;
}

function readSnippets(value: unknown): Map<string, number> {
  const snippets = new Map<string, number>();
  for (const item of arrayParam(value) ?? []) {
    if (typeof item !== "string") {
      continue;
    }
    const [attribute = "", words] = item.split(":");
    snippets.set(attribute, numberParam(words, DEFAULT_SNIPPET_WORDS) || DEFAULT_SNIPPET_WORDS);
  }
  return snippets;
}

function nonEmpty(value: unknown): boolean {
  if (typeof value === "string") {
    return value.trim().length > 0;
  }
  return Array.isArray(value) && value.length > 0;
}

function stringParam(value: unknown, fallback: string): string {
  return typeof value === "string" ? value : fallback;
}

/** Reads one request of the multi-search into the terms of Relevan. */
export function readQuery(input: unknown): InstantSearchQuery {
  const value = isRecord(input) ? input : {};
  // InstantSearch nests the parameters in `params`. algoliasearch 5 can put them at the top level.
  const params = isRecord(value["params"]) ? { ...value, ...value["params"] } : value;
  const unsupported: string[] = [];
  for (const name of ["filters", "tagFilters"]) {
    if (nonEmpty(params[name])) {
      unsupported.push(`${name} ${JSON.stringify(params[name])}`);
    }
  }
  const facetName = params["facetName"] ?? params["facet"];
  const isFacetSearch = params["type"] === "facet" || typeof params["facetQuery"] === "string";
  return {
    indexName: stringParam(value["indexName"], ""),
    query: stringParam(params["query"], ""),
    page: numberParam(params["page"], 0),
    hitsPerPage: Math.min(numberParam(params["hitsPerPage"], DEFAULT_HITS_PER_PAGE), MAX_SIZE),
    filters: [
      ...readFacetFilters(params["facetFilters"], unsupported),
      ...readNumericFilters(params["numericFilters"], unsupported),
    ],
    facets: readFacets(params["facets"]),
    maxValuesPerFacet: Math.min(
      numberParam(params["maxValuesPerFacet"], DEFAULT_MAX_VALUES_PER_FACET),
      MAX_SIZE,
    ),
    highlightPreTag: stringParam(params["highlightPreTag"], "<em>"),
    highlightPostTag: stringParam(params["highlightPostTag"], "</em>"),
    snippets: readSnippets(params["attributesToSnippet"]),
    snippetEllipsisText: stringParam(params["snippetEllipsisText"], "…"),
    ...(isFacetSearch && typeof facetName === "string"
      ? {
          facetSearch: {
            facetName,
            facetQuery: stringParam(params["facetQuery"], ""),
            maxFacetHits: Math.min(numberParam(params["maxFacetHits"], 10), MAX_SIZE),
          },
        }
      : {}),
    unsupported,
  };
}

/** Reads the requests of `search([...])` (InstantSearch) and of `search({ requests })` (algoliasearch 5). */
export function readQueries(params: unknown): InstantSearchQuery[] {
  const list = isRecord(params) && Array.isArray(params["requests"]) ? params["requests"] : params;
  if (!Array.isArray(list)) {
    return [];
  }
  return list.map((item: unknown) => readQuery(item));
}
