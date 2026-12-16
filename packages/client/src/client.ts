import { collectorInternals } from "./collector-internals.js";
import { type RelevanCollector, createRelevanCollector } from "./collector.js";
import {
  type RelevanSearchClient,
  type RelevanSearchClientOptions,
  createSearchClient,
} from "./search-client.js";

export {
  INTEGRATION_HEADER_VALUE,
  RelevanError,
  SESSION_STORAGE_KEY,
  type SearchOptions,
  readStoredSessionId,
} from "./search-client.js";

/** The options of `createRelevanClient`. */
export interface RelevanClientOptions extends RelevanSearchClientOptions {
  /**
   * The behavior event collector of the page. Searches then send its session id
   * as `sessionId` and record their results for attribution.
   */
  collector?: RelevanCollector;
  /**
   * Starts a collector for the same index, key, and fetch, and joins it to the
   * client as `collector` does. It is on `client.collector`. A given `collector` wins.
   */
  collect?: boolean;
}

/** A client for the public search routes of one index. */
export interface RelevanClient extends RelevanSearchClient {
  /** The collector that the client joins, if any. */
  readonly collector?: RelevanCollector;
}

/**
 * Creates a client for the public search routes of one index. With a
 * collector, the client sends the session id of the collector. Without one, it
 * keeps the session id of the API in `sessionStorage`. It sets no cookie.
 */
export function createRelevanClient(options: RelevanClientOptions): RelevanClient {
  const pageCollector =
    options.collector ??
    (options.collect === true
      ? createRelevanCollector({
          apiBaseUrl: options.apiBaseUrl,
          orgSlug: options.orgSlug,
          indexName: options.indexName,
          publishableKey: options.publishableKey,
          ...(options.fetch === undefined ? {} : { fetch: options.fetch }),
        })
      : undefined);
  const session = pageCollector === undefined ? undefined : collectorInternals(pageCollector);
  const client = createSearchClient(options, session);
  return pageCollector === undefined ? client : { ...client, collector: pageCollector };
}
