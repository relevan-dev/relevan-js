import type { FeedbackGrade, FeedbackSource, SearchFilter } from "@relevan-dev/client/server";

import type { RelevanConnectionOptions } from "./client.js";
import type { DocumentOptions, RelevanDocument } from "./documents.js";
import type { FeedbackContext } from "./shared.js";

/** The options of `createRelevanLangChain`, and of each retriever and tool. */
export interface RelevanLangChainOptions extends RelevanConnectionOptions, DocumentOptions {
  /** The index to search. Defaults to `RELEVAN_INDEX`. */
  index?: string;
  /** How many documents a search returns, from 1 to 100. Defaults to 4, as the Python retriever. */
  k?: number;
  /** Filters of every search, joined with AND. The model of an agent cannot change them. */
  filters?: SearchFilter[];
  /** The one partition to search, such as the tenant, for an index with a partition field. */
  partition?: string;
  /** `eval` marks the feedback of a test run, so it stays out of production learning. */
  source?: FeedbackSource;
}

/**
 * Where a click or a conversion finds its search: the fields passed in, then
 * the `document` or `documents`, then the recent searches of the session.
 */
export interface AttributionSource extends FeedbackContext {
  /** The index of the search. Defaults to the index of the document, then the options. */
  index?: string;
  /** The queryId of the search. An opaque string: pass it exactly as the search returned it. */
  queryId?: string;
  /** The 0-based position of the result in that search. */
  position?: number;
  /**
   * Where to look for the search that returned the object: Documents of the
   * retriever, ToolMessages of the search tool, or the `messages` of an agent state.
   */
  documents?: readonly unknown[];
}

/** A click of a real person on a result. An agent's pick is never a click. */
export interface RelevanClickEvent extends AttributionSource {
  /** The id of the result. Defaults to the id of `document`. */
  objectId?: string;
  /** The Document that the person clicked. It gives the object, the search, and the position. */
  document?: RelevanDocument;
}

/** A conversion: the outcome that the product exists for, such as a signup, a purchase, or a solved ticket. */
export interface RelevanConversionEvent extends AttributionSource {
  /** A short name of the outcome, such as `signup`. */
  label?: string;
  /** The result that converted. Defaults to the id of `document`. */
  objectId?: string;
  /** The Document that converted. */
  document?: RelevanDocument;
}

/** A judgment of a whole search, once for each queryId. */
export interface RelevanSearchJudgmentEvent extends FeedbackContext {
  /** Documents of the one search that is judged. */
  documents: readonly RelevanDocument[];
  /** How well the whole search served the reader: 0 not at all, 1 in part, 2 well. */
  grade?: FeedbackGrade;
  /** The grades of single results by id: 0 not useful, 1 a little useful, 2 very useful. */
  grades?: Record<string, FeedbackGrade>;
  /** What the reader wanted, and why the results did or did not match it. At most 2000 characters. */
  description?: string;
}
