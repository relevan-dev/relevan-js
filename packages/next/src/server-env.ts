import {
  type RelevanServerClient,
  type RelevanServerClientOptions,
  createRelevanServerClient,
} from "@relevan-dev/client/server";

import { INTEGRATION_HEADER_VALUE } from "./shared.js";

/** The options of `relevan()`. Each one replaces its environment variable. */
export type RelevanEnvOptions = Partial<RelevanServerClientOptions>;

let cached: { key: string; client: RelevanServerClient } | undefined;

function required(value: string | undefined, name: string): string {
  if (!value) {
    throw new Error(
      `@relevan-dev/next needs ${name}. Set it in the environment of the server, such as .env.local, or pass it to relevan().`,
    );
  }
  return value;
}

/**
 * The server client of `@relevan-dev/client/server`, configured from the
 * environment: `RELEVAN_API_KEY`, `RELEVAN_ORG`, and optionally
 * `RELEVAN_API_URL`. Its requests send `X-Relevan-Integration: next/<version>`.
 */
export function relevan(options: RelevanEnvOptions = {}): RelevanServerClient {
  const config: RelevanServerClientOptions = {
    integration: INTEGRATION_HEADER_VALUE,
    ...options,
    apiKey: required(options.apiKey ?? process.env["RELEVAN_API_KEY"], "RELEVAN_API_KEY"),
    orgSlug: required(options.orgSlug ?? process.env["RELEVAN_ORG"], "RELEVAN_ORG"),
  };
  const apiBaseUrl = options.apiBaseUrl ?? process.env["RELEVAN_API_URL"];
  if (apiBaseUrl) {
    config.apiBaseUrl = apiBaseUrl;
  }
  if (options.fetch !== undefined) {
    return createRelevanServerClient(config);
  }
  const key = JSON.stringify([
    config.apiKey,
    config.orgSlug,
    config.apiBaseUrl,
    config.integration,
  ]);
  if (cached?.key !== key) {
    cached = { key, client: createRelevanServerClient(config) };
  }
  return cached.client;
}

/** The index of `RELEVAN_INDEX`, the default index of the route, `search`, and `reportConversion`. */
export function defaultIndex(): string | undefined {
  const index = process.env["RELEVAN_INDEX"];
  return index === "" ? undefined : index;
}
