import {
  type RelevanServerClient,
  type RelevanServerClientOptions,
  createRelevanServerClient,
} from "@relevan-dev/client/server";

import { INTEGRATION_HEADER_VALUE } from "./shared.js";

/** How to reach Relevan. Each option replaces its environment variable. */
export interface RelevanConnectionOptions {
  /** A server client of `@relevan-dev/client/server`. The other options of this group are then unused. */
  client?: RelevanServerClient;
  /** A read or write API key. Defaults to `RELEVAN_API_KEY`. It is a secret: keep it on the server. */
  apiKey?: string;
  /** The organization slug. Defaults to `RELEVAN_ORG`. */
  orgSlug?: string;
  /** The base URL of the API. Defaults to `RELEVAN_API_URL`, then `https://api.relevan.dev`. */
  apiBaseUrl?: string;
  /** The fetch function. Defaults to the global `fetch`. */
  fetch?: typeof fetch;
}

function required(value: string | undefined, name: string): string {
  if (!value) {
    throw new Error(
      `@relevan-dev/ai needs ${name}. Set it in the environment of the server, or pass it to createRelevanAI().`,
    );
  }
  return value;
}

/**
 * Returns a function that makes the server client on its first call, so an
 * app can create its tools at module load, before the environment is read.
 * Its requests send `X-Relevan-Integration: ai/<version>`.
 */
export function lazyClient(options: RelevanConnectionOptions): () => RelevanServerClient {
  let client = options.client;
  return () => {
    if (client === undefined) {
      const config: RelevanServerClientOptions = {
        integration: INTEGRATION_HEADER_VALUE,
        apiKey: required(options.apiKey ?? process.env["RELEVAN_API_KEY"], "RELEVAN_API_KEY"),
        orgSlug: required(options.orgSlug ?? process.env["RELEVAN_ORG"], "RELEVAN_ORG"),
      };
      const apiBaseUrl = options.apiBaseUrl ?? process.env["RELEVAN_API_URL"];
      if (apiBaseUrl) {
        config.apiBaseUrl = apiBaseUrl;
      }
      if (options.fetch) {
        config.fetch = options.fetch;
      }
      client = createRelevanServerClient(config);
    }
    return client;
  };
}
