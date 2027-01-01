/**
 * The request and response shapes of the public search routes. They mirror
 * `searchRequestSchema`, `searchResultSchema`, and `feedbackRequestSchema` in
 * `apps/api/src/schemas`.
 */

/** An exact-match filter. */
export interface TermFilter {
  field: string;
  value: string | number | boolean;
}

/** A match on one of several values. */
export interface TermsFilter {
  field: string;
  values: (string | number | boolean)[];
}

/** A range on a number or date field. */
export interface RangeFilter {
  field: string;
  gte?: string | number;
  lte?: string | number;
}

/** Not equals. A document with no value in the field matches. */
export interface NotTermFilter {
  field: string;
  notValue: string | number | boolean;
}

/** A match on none of several values. A document with no value in the field matches. */
export interface NotTermsFilter {
  field: string;
  notValues: (string | number | boolean)[];
}

/** `true` matches a document with a value in the field, and `false` a document with none. */
export interface ExistsFilter {
  field: string;
  exists: boolean;
}

/** One filter of a search. The filters of a search are ANDed. */
export type SearchFilter =
  | TermFilter
  | TermsFilter
  | RangeFilter
  | NotTermFilter
  | NotTermsFilter
  | ExistsFilter;

/** The body of `POST /search`. The client adds the session id. */
export interface SearchRequest {
  query: string;
  size?: number;
  from?: number;
  filters?: SearchFilter[];
  mode?: "search" | "autocomplete";
}

/** One result of a search. */
export interface SearchHit {
  id: string;
  score: number | null;
  document: Record<string, unknown>;
  highlights?: Record<string, string[]>;
  explanation: string;
  matchedFields: string[];
  matchedTerms: string[];
}

/** The part of the search context that this package reads. The API sends more fields. */
export interface SearchContext {
  queryId: string;
  sessionId: string;
  totalHits: number;
  [key: string]: unknown;
}

/** The body of a `POST /search` response. */
export interface SearchResponse {
  results: SearchHit[];
  searchContext: SearchContext;
}

/** A click on one result of a search. */
export interface ClickEvent {
  /** The queryId of the search that returned the result. */
  queryId: string;
  /** The id of the result. */
  objectId: string;
  /** The 0-based position of the result in the response. */
  position: number;
}
