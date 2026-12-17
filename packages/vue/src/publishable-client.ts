import { createRelevanClient } from "@relevan-dev/client";

import type { RelevanVueClient } from "./context.js";

import { INTEGRATION_HEADER_VALUE } from "./shared.js";

const DEFAULT_API_BASE_URL = "https://api.relevan.dev";

/** The options of `publishableClient`. */
export interface RelevanPublishableOptions {
  /** The publishable key of the index, `relevan_pub_...`. It is not a secret. */
  publishableKey: string;
  /** The slug of the organization that owns the index. */
  orgSlug: string;
  /** The base URL of the Relevan API. Defaults to `https://api.relevan.dev`. */
  apiBaseUrl?: string;
  /** Start the behavior event collector of `@relevan-dev/client` too. Defaults to false. */
  collect?: boolean;
  /** The fetch function. Defaults to the global `fetch`. */
  fetch?: typeof fetch;
}

/**
 * The clients of an app with no server, such as a single-page app on a static
 * host, for `createRelevan({ client: publishableClient({...}), index })`. They
 * search Relevan from the browser with the publishable key, and each picked
 * result sends its click from the browser. That feedback counts less than
 * feedback from a server, and a conversion cannot be reported.
 */
export function publishableClient(
  options: RelevanPublishableOptions,
): (index: string | undefined) => RelevanVueClient {
  return (index) => {
    if (index === undefined) {
      throw new Error("@relevan-dev/vue needs an index with a publishable key.");
    }
    return createRelevanClient({
      apiBaseUrl: options.apiBaseUrl ?? DEFAULT_API_BASE_URL,
      orgSlug: options.orgSlug,
      indexName: index,
      publishableKey: options.publishableKey,
      integration: INTEGRATION_HEADER_VALUE,
      ...(options.collect === undefined ? {} : { collect: options.collect }),
      ...(options.fetch === undefined ? {} : { fetch: options.fetch }),
    });
  };
}
