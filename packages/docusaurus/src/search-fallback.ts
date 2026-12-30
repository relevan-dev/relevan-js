import type {
  RelevanClient,
  SearchFilter,
  SearchRequest,
  SearchResponse,
} from "@relevan-dev/client";

/** The message of the 400 that the search route gives for a filter on a field that the index does not have. */
const UNKNOWN_FIELD = /^Filter references unknown field '([^']+)'/;

/** The answer to a search that failed: no results, and no queryId for a click. */
const NO_ANSWER: SearchResponse = {
  results: [],
  searchContext: { queryId: "", sessionId: "", totalHits: 0 },
};

/** The field of a 400 "unknown field" error of the search route, or undefined for any other error. */
export function unknownFilterField(error: unknown): string | undefined {
  if (typeof error !== "object" || error === null) {
    return undefined;
  }
  const { status, message } = error as { status?: unknown; message?: unknown };
  if (status !== 400 || typeof message !== "string") {
    return undefined;
  }
  return UNKNOWN_FIELD.exec(message)?.[1];
}

/** The options of `withSearchFallback`. */
export interface SearchFallbackOptions {
  /** Where the fields that the index does not have are kept for the session. Null keeps them in memory only. */
  storage: Pick<Storage, "getItem" | "setItem"> | null;
  /** The storage key, one for each index. */
  storageKey: string;
  /** Called with the error of each search that fails. */
  onUnavailable: (error: unknown) => void;
  /** Called after each search that Relevan answers. */
  onAvailable: () => void;
}

function readFields(options: SearchFallbackOptions): Set<string> {
  try {
    const stored: unknown = JSON.parse(options.storage?.getItem(options.storageKey) ?? "[]");
    return new Set(
      Array.isArray(stored) ? stored.filter((field) => typeof field === "string") : [],
    );
  } catch {
    // A browser that blocks storage throws on access, and a damaged value does not parse.
    return new Set();
  }
}

function writeFields(options: SearchFallbackOptions, fields: ReadonlySet<string>): void {
  try {
    options.storage?.setItem(options.storageKey, JSON.stringify(Array.from(fields)));
  } catch {
    // The fields stay in memory for this page.
  }
}

function withoutFields(
  filters: SearchFilter[] | undefined,
  fields: ReadonlySet<string>,
): SearchFilter[] | undefined {
  return filters?.filter((filter) => !fields.has(filter.field));
}

/**
 * Wraps the search of a client for the modal:
 *
 * - The version and language filters name fields that an index may not have.
 *   A sitemap source writes `version` only to a source that it found to be
 *   versioned docs. When the API answers 400 for a filter on an unknown field,
 *   the search runs again without the filters on that field, and the field
 *   is left out of each later search of the session.
 * - Any other failure, such as a 401, a 500, or a network error, calls
 *   `onUnavailable` and gives an answer with no results. The search never
 *   rejects: DocSearch would show "No results" for it and leave the rejection
 *   unhandled.
 */
export function withSearchFallback(
  client: RelevanClient,
  options: SearchFallbackOptions,
): RelevanClient {
  const unknownFields = readFields(options);

  async function search(
    request: SearchRequest,
    searchOptions?: Parameters<RelevanClient["search"]>[1],
  ) {
    const { filters: requested, ...rest } = request;
    let filters = withoutFields(requested, unknownFields);
    for (;;) {
      let response: SearchResponse;
      try {
        // oxlint-disable-next-line eslint/no-await-in-loop -- each retry waits for the answer to the search before it
        response = await client.search(
          { ...rest, ...(filters === undefined || filters.length === 0 ? {} : { filters }) },
          searchOptions,
        );
      } catch (error) {
        const field = unknownFilterField(error);
        if (field === undefined || filters?.some((filter) => filter.field === field) !== true) {
          options.onUnavailable(error);
          return NO_ANSWER;
        }
        unknownFields.add(field);
        writeFields(options, unknownFields);
        filters = withoutFields(filters, unknownFields);
        continue;
      }
      options.onAvailable();
      return response;
    }
  }

  return { ...client, search };
}
