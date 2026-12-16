import { createRelevanInstantSearchHandler } from "@relevan-dev/instantsearch/server";

/**
 * The InstantSearch handler. RELEVAN_API_KEY is a read and write key: it stays
 * on the server. The handler reads it on the first request, so `next build`
 * runs without it.
 */
export const relevan = createRelevanInstantSearchHandler({
  apiKey: process.env["RELEVAN_API_KEY"] ?? "",
  orgSlug: process.env["RELEVAN_ORG"] ?? "",
  ...(process.env["RELEVAN_API"] === undefined ? {} : { apiBaseUrl: process.env["RELEVAN_API"] }),
  indexes: [process.env["NEXT_PUBLIC_RELEVAN_INDEX"] ?? "products"],
});
