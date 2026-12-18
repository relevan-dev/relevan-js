import {
  type RelevanClient,
  type RelevanClientOptions,
  createRelevanClient as createPublicClient,
} from "@relevan-dev/client";
import {
  type RelevanAskClient,
  type RelevanAskOptions,
  type RelevanAskTransportOptions,
  createRelevanAskClient as createAskClient,
  relevanAskTransport as askTransport,
} from "@relevan-dev/client/ask";

import { VERSION } from "./version.js";

/** The value of the `X-Relevan-Integration` header of a client from this package. */
export const INTEGRATION_HEADER_VALUE = `react/${VERSION}`;

/**
 * Creates the client of `@relevan-dev/client` for the public search routes of one
 * index. Its requests name this package in the `X-Relevan-Integration` header.
 */
export function createRelevanClient(options: RelevanClientOptions): RelevanClient {
  return createPublicClient({ integration: INTEGRATION_HEADER_VALUE, ...options });
}

/**
 * Creates the Ask AI client of `@relevan-dev/client/ask` for one index, for
 * `<AskAi>` and `useRelevanAsk`. Its requests name this package in the
 * `X-Relevan-Integration` header.
 */
export function createRelevanAskClient(options: RelevanAskOptions): RelevanAskClient {
  return createAskClient({ integration: INTEGRATION_HEADER_VALUE, ...options });
}

/**
 * The options of an AI SDK transport for the Ask AI route of one index: pass
 * them to `new DefaultChatTransport(...)` for `useChat`, or as the `transport`
 * of the InstantSearch `Chat` widget. Its requests name this package in the
 * `X-Relevan-Integration` header.
 */
export function relevanAskTransport(options: RelevanAskOptions): RelevanAskTransportOptions {
  return askTransport({ integration: INTEGRATION_HEADER_VALUE, ...options });
}
