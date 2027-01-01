import {
  DEFAULT_MIN_QUERY_LENGTH,
  type SearchFilter,
  type SearchHit,
  type SearchRequest,
  type SearchResponse,
  isLongEnough,
  searchAsYouType,
} from "@relevan-dev/client";
import {
  type MaybeRefOrGetter,
  type Ref,
  computed,
  getCurrentScope,
  onScopeDispose,
  readonly,
  ref,
  shallowRef,
  toValue,
  watch,
} from "vue";

import { type RelevanVueClient, useRelevanContext } from "./context.js";

/** The wait after the last change of the query before a search, as in `@relevan-dev/react`. */
const DEFAULT_DEBOUNCE_MS = 150;

/** The options of `useRelevanSearch`. */
export interface UseRelevanSearchOptions {
  /** The index, when the route serves more than one. */
  index?: string;
  /** The client. Defaults to the client of `createRelevan` for `index`. */
  client?: RelevanVueClient;
  /** The wait after the last change of the query before a search. Defaults to 150 ms. */
  debounceMs?: number;
  /** The query at the start. */
  initialQuery?: string;
  /** The number of results. The API default applies when it is not set. */
  size?: MaybeRefOrGetter<number | undefined>;
  /** The filters of each search. */
  filters?: MaybeRefOrGetter<SearchFilter[] | undefined>;
  /**
   * The mode of the searches as the reader types. Defaults to `autocomplete`,
   * a prefix match with no model calls. On an index with no autocomplete
   * field, the composable falls back to `search`. `submit` always sends `search`.
   */
  mode?: MaybeRefOrGetter<SearchRequest["mode"]>;
  /** The fewest characters of the trimmed query before a search as the reader types. Defaults to 2. */
  minQueryLength?: MaybeRefOrGetter<number | undefined>;
}

/** The state and actions of `useRelevanSearch`. */
export interface UseRelevanSearchResult {
  /** The query. Bind it with `v-model`. */
  query: Ref<string>;
  /**
   * Runs a full search in mode `search` at once, with no debounce and no
   * minimum length. Call it on Enter, on a search button, or on "see all
   * results". With a `query`, it also sets the query.
   */
  submit: (query?: string) => void;
  /** The results of the last search that finished. */
  results: Readonly<Ref<readonly SearchHit[]>>;
  /** The queryId of the search that returned `results`. */
  queryId: Readonly<Ref<string | undefined>>;
  /** The session id of the search that returned `results`. */
  sessionId: Readonly<Ref<string | undefined>>;
  /** The number of documents that match the query, past the returned page. */
  totalHits: Readonly<Ref<number>>;
  /** True from a change of the query until its search finishes. */
  isLoading: Readonly<Ref<boolean>>;
  error: Readonly<Ref<Error | undefined>>;
  /** Records a click on a result. `position` is the 0-based index of the hit in `results`. */
  trackClick: (hit: SearchHit, position: number) => void;
}

interface Settled {
  results: SearchHit[];
  queryId: string | undefined;
  sessionId: string | undefined;
  totalHits: number;
  error: Error | undefined;
}

const NOTHING: Settled = {
  results: [],
  queryId: undefined,
  sessionId: undefined,
  totalHits: 0,
  error: undefined,
};

function settledOf(response: SearchResponse): Settled {
  const context = response.searchContext;
  return {
    results: response.results,
    queryId: context.queryId,
    sessionId: context.sessionId,
    totalHits: context.totalHits,
    error: undefined,
  };
}

/** Runs a search after `delayMs`, and returns the function that cancels it. A canceled search reports nothing. */
function scheduleSearch(
  client: RelevanVueClient,
  request: SearchRequest,
  delayMs: number,
  done: (outcome: SearchResponse | Error) => void,
): () => void {
  const controller = new AbortController();
  async function run() {
    let outcome: SearchResponse | Error;
    try {
      const { mode, ...rest } = request;
      outcome = await searchAsYouType(client, rest, { mode, signal: controller.signal });
    } catch (error) {
      outcome = error instanceof Error ? error : new Error(String(error));
    }
    if (!controller.signal.aborted) {
      done(outcome);
    }
  }
  const timer = setTimeout(() => {
    void run();
  }, delayMs);
  return () => {
    clearTimeout(timer);
    controller.abort();
  };
}

/** A query that the reader submitted. The number makes a second submit of the same query search again. */
interface Submission {
  query: string;
  count: number;
}

/**
 * Searches an index as the reader types, in mode `autocomplete` by default.
 * It waits `debounceMs` after the last change of the query, skips a query
 * shorter than `minQueryLength`, and aborts the request of an older query.
 * `submit` runs a full search in mode `search`. It searches in the browser
 * only, so a server render shows no results.
 */
export function useRelevanSearch(options: UseRelevanSearchOptions = {}): UseRelevanSearchResult {
  const client = options.client ?? useRelevanContext().clientFor(options.index);
  const debounceMs = options.debounceMs ?? DEFAULT_DEBOUNCE_MS;
  const query = ref(options.initialQuery ?? "");
  const settled = shallowRef<Settled>(NOTHING);
  const isLoading = ref(false);
  const submission = shallowRef<Submission | undefined>(undefined);
  const submitted = computed(() => {
    const trimmed = query.value.trim();
    return trimmed.length > 0 && submission.value?.query === trimmed;
  });

  const request = computed((): SearchRequest | undefined => {
    const trimmed = query.value.trim();
    const minQueryLength = toValue(options.minQueryLength) ?? DEFAULT_MIN_QUERY_LENGTH;
    if (!submitted.value && !isLongEnough(trimmed, minQueryLength)) {
      return undefined;
    }
    const size = toValue(options.size);
    const mode = submitted.value ? "search" : toValue(options.mode);
    const filters = toValue(options.filters);
    return {
      query: trimmed,
      ...(size === undefined ? {} : { size }),
      ...(mode === undefined ? {} : { mode }),
      ...(filters === undefined ? {} : { filters }),
    };
  });
  // Equal requests give the same key, so a new filters array with the same filters does not search again.
  // The submit count makes a second submit of the same query a new key.
  const requestKey = computed(() =>
    request.value === undefined
      ? undefined
      : JSON.stringify([request.value, submitted.value ? submission.value?.count : 0]),
  );

  let cancel: (() => void) | undefined;
  watch(
    requestKey,
    () => {
      cancel?.();
      const current = request.value;
      if (current === undefined) {
        settled.value = NOTHING;
        isLoading.value = false;
        return;
      }
      if (typeof window === "undefined") {
        return;
      }
      isLoading.value = true;
      cancel = scheduleSearch(client, current, submitted.value ? 0 : debounceMs, (outcome) => {
        isLoading.value = false;
        settled.value =
          outcome instanceof Error ? { ...settled.value, error: outcome } : settledOf(outcome);
      });
    },
    { immediate: true },
  );
  if (getCurrentScope() !== undefined) {
    onScopeDispose(() => {
      cancel?.();
    });
  }

  function submit(next?: string) {
    if (next !== undefined) {
      query.value = next;
    }
    const trimmed = query.value.trim();
    const count = (submission.value?.count ?? 0) + 1;
    submission.value = trimmed.length === 0 ? undefined : { query: trimmed, count };
  }

  function trackClick(hit: SearchHit, position: number) {
    const { queryId, sessionId } = settled.value;
    if (queryId !== undefined) {
      void client.trackClick({
        queryId,
        objectId: hit.id,
        position,
        ...(sessionId === undefined ? {} : { sessionId }),
      });
    }
  }

  return {
    query,
    submit,
    results: computed(() => settled.value.results),
    queryId: computed(() => settled.value.queryId),
    sessionId: computed(() => settled.value.sessionId),
    totalHits: computed(() => settled.value.totalHits),
    isLoading: readonly(isLoading),
    error: computed(() => settled.value.error),
    trackClick,
  };
}
