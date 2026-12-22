/**
 * The request and response shapes of the private routes that the server client
 * calls. They mirror `searchRequestSchema`, `feedbackRequestSchema`,
 * `behaviorEventSchema`, and `filterValuesRequestSchema` in `apps/api/src/schemas`.
 */

import type { SearchFilter, SearchRequest } from "./types.js";

/** The body of `POST /v1/{orgSlug}/indexes/{indexName}/search` from a server. */
export interface ServerSearchRequest extends SearchRequest {
  /** The session of the reader. Send back the `sessionId` of an earlier response to continue it. */
  sessionId?: string;
  /** A stable id of the logged-in user. Relevan stores only its hash. */
  customerId?: string;
  /** The one partition to search, for an index with a partition field. */
  partition?: string;
  /** A value of the routing field, for an index that routes its documents by a field. */
  routing?: string;
  /** Weight multipliers for terms of the query. */
  boost?: Record<string, number>;
}

/** What a feedback event reports. */
export type FeedbackAction = "click" | "llm_judgment" | "conversion" | "search_judgment";

/** Whether feedback comes from real traffic or from a test run. */
export type FeedbackSource = "production" | "eval";

/** A grade: 0 not useful, 1 a little useful, 2 very useful. */
export type FeedbackGrade = 0 | 1 | 2;

/** One graded result of a `search_judgment`. */
export interface SearchJudgmentResult {
  objectId: string;
  grade: FeedbackGrade;
  position?: number;
}

/** The body of `POST /v1/{orgSlug}/indexes/{indexName}/feedback`. */
export interface FeedbackEvent {
  actionName: FeedbackAction;
  /** Defaults to `production` on the API. */
  source?: FeedbackSource;
  /** The queryId of the search that this feedback is about. */
  queryId?: string;
  /** The id of the result. Required for `click` and `llm_judgment`. */
  objectId?: string;
  /** The 0-based position of the result in the response. */
  position?: number;
  /** A short name of a conversion, such as `signup` or `purchase`. */
  label?: string;
  sessionId?: string;
  customerId?: string;
  grade?: FeedbackGrade;
  /** The graded results of a `search_judgment`. */
  results?: SearchJudgmentResult[];
  description?: string;
  intent?: string;
  missing?: string;
  workaround?: string;
}

/** A click on one result, reported from the server. */
export interface ServerClickEvent {
  queryId: string;
  objectId: string;
  /** The 0-based position of the result in the response. */
  position: number;
  sessionId?: string;
  customerId?: string;
  source?: FeedbackSource;
}

/** A conversion, such as a purchase, a signup, or a hire. It needs a `queryId`, a `sessionId`, or a `customerId`. */
export interface ServerConversionEvent {
  /** A short name of the conversion, such as `signup`. */
  label?: string;
  /** The result that converted. */
  objectId?: string;
  /** The search that led to the conversion. */
  queryId?: string;
  /** The 0-based position of the result in that search. */
  position?: number;
  sessionId?: string;
  customerId?: string;
  source?: FeedbackSource;
}

/** One behavior event in UBI 1.3 fields, for `POST /v1/{orgSlug}/indexes/{indexName}/events`. */
export interface ServerBehaviorEvent {
  action_name: "click" | "view" | "impression" | "add_to_cart" | "purchase";
  /** ISO 8601 time of the event. */
  timestamp: string;
  session_id: string;
  client_id?: string;
  query_id?: string;
  customerId?: string;
  event_attributes: {
    object: { object_id: string };
    position?: { ordinal: number };
    relevan?: {
      event_id?: string;
      order_id?: string;
      quantity?: number;
      value?: number;
      currency?: string;
      experiment?: { name: string; arm: string };
    };
  };
}

/** The answer of the events route. */
export interface BehaviorEventsResult {
  accepted: number;
  rejected: { index: number; reason: string }[];
}

/** The body of `POST /v1/{orgSlug}/indexes/{indexName}/filter-values`. */
export interface FilterValuesRequest {
  /**
   * The search query text. The counts then cover the documents that a search
   * with the same `query` and `filters` returns. Leave it out for the counts of
   * the whole index: the route rejects an empty string.
   */
  query?: string;
  fields?: string[];
  size?: number;
  filters?: SearchFilter[];
  partition?: string;
  routing?: string;
}

/** The values of one text, id, boolean, or array field. */
export interface FieldFilterValues {
  values: { value: string | boolean; count: number }[];
  otherCount: number;
  total: number;
  missing: number;
  distinct: number;
  complete: boolean;
}

/** The range of one number or date field. */
export interface FieldRangeValues {
  min: number | string | null;
  max: number | string | null;
  total: number;
  missing: number;
}

/** The answer of the filter-values route. */
export interface FilterValuesResult {
  count: number;
  fields: Record<string, FieldFilterValues>;
  ranges: Record<string, FieldRangeValues>;
}
