import type { H3Event } from "h3";

import {
  type RelevanServerClient,
  type RelevanServerClientOptions,
  createRelevanServerClient,
} from "@relevan-dev/client/server";

import { useRuntimeConfig } from "#imports";

import { INTEGRATION_HEADER_VALUE } from "./shared.js";

/** The server part of the runtime config, `runtimeConfig.relevan`. Nuxt fills each value from `NUXT_RELEVAN_*` at run time. */
export interface RelevanServerConfig {
  apiKey: string;
  org: string;
  apiUrl: string;
  index: string;
  indexes: string[];
  sessionCookie: boolean;
  conversions: boolean;
}

/** The options of `useRelevanServer`. Each one replaces its runtime config value. */
export type RelevanServerOptions = Partial<RelevanServerClientOptions>;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function text(value: unknown): string {
  return typeof value === "string" ? value : "";
}

/** The `runtimeConfig.relevan` of the app, with `RELEVAN_*` from the environment where it is empty. */
export function relevanServerConfig(event?: H3Event): RelevanServerConfig {
  const runtimeConfig: unknown = useRuntimeConfig(event);
  const config =
    isRecord(runtimeConfig) && isRecord(runtimeConfig["relevan"]) ? runtimeConfig["relevan"] : {};
  const indexes = Array.isArray(config["indexes"])
    ? config["indexes"].filter((index): index is string => typeof index === "string")
    : [];
  return {
    apiKey: text(config["apiKey"]) || (process.env["RELEVAN_API_KEY"] ?? ""),
    org: text(config["org"]) || (process.env["RELEVAN_ORG"] ?? ""),
    apiUrl: text(config["apiUrl"]) || (process.env["RELEVAN_API_URL"] ?? ""),
    index: text(config["index"]) || (process.env["RELEVAN_INDEX"] ?? ""),
    indexes,
    sessionCookie: config["sessionCookie"] !== false,
    conversions: config["conversions"] !== false,
  };
}

let cached: { key: string; client: RelevanServerClient } | undefined;

function required(value: string | undefined, name: string): string {
  if (!value) {
    throw new Error(
      `@relevan-dev/nuxt needs ${name}. Set it in the environment of the server, such as .env.`,
    );
  }
  return value;
}

/**
 * The server client of `@relevan-dev/client/server`, configured from the
 * runtime config: `NUXT_RELEVAN_API_KEY` and `NUXT_RELEVAN_ORG`, or
 * `RELEVAN_API_KEY` and `RELEVAN_ORG`. Its requests send
 * `X-Relevan-Integration: nuxt/<version>`.
 */
export function useRelevanServer(
  event?: H3Event,
  options: RelevanServerOptions = {},
): RelevanServerClient {
  const config = relevanServerConfig(event);
  const clientOptions: RelevanServerClientOptions = {
    integration: INTEGRATION_HEADER_VALUE,
    ...options,
    apiKey: required(options.apiKey ?? config.apiKey, "NUXT_RELEVAN_API_KEY or RELEVAN_API_KEY"),
    orgSlug: required(options.orgSlug ?? config.org, "NUXT_RELEVAN_ORG or RELEVAN_ORG"),
  };
  const apiBaseUrl = options.apiBaseUrl ?? config.apiUrl;
  if (apiBaseUrl) {
    clientOptions.apiBaseUrl = apiBaseUrl;
  }
  if (options.fetch !== undefined) {
    return createRelevanServerClient(clientOptions);
  }
  const key = JSON.stringify([
    clientOptions.apiKey,
    clientOptions.orgSlug,
    clientOptions.apiBaseUrl,
    clientOptions.integration,
  ]);
  if (cached?.key !== key) {
    cached = { key, client: createRelevanServerClient(clientOptions) };
  }
  return cached.client;
}

/** The default index, from `runtimeConfig.relevan.index` or `RELEVAN_INDEX`. */
export function defaultIndex(event?: H3Event): string | undefined {
  const { index } = relevanServerConfig(event);
  return index === "" ? undefined : index;
}
