import {
  type RelevanClient,
  type RelevanClientOptions,
  createRelevanClient as createPublicClient,
} from "@relevan-dev/client";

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
