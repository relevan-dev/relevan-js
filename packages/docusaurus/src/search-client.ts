import { createRelevanClient } from "@relevan-dev/react";
import { useMemo, useState } from "react";

import type { RelevanThemeConfig } from "./theme-config.js";

import { withSearchFallback } from "./search-fallback.js";
import { VERSION } from "./version.js";

/** The value of the `X-Relevan-Integration` header of the searches and clicks of this theme. */
const INTEGRATION_HEADER_VALUE = `docusaurus/${VERSION}`;

let reportedUnavailable = false;

/** Logs the first failed search of the page, so the console shows the reason once. */
function reportUnavailable(error: unknown): void {
  if (!reportedUnavailable) {
    reportedUnavailable = true;
    console.error(
      "[relevan] The search failed. The modal shows that search is unavailable.",
      error,
    );
  }
}

function sessionStorageOrNull(): Storage | null {
  try {
    return window.sessionStorage;
  } catch {
    // A browser that blocks storage throws on access, and a server has no window.
    return null;
  }
}

/**
 * The client of the modal, and whether the last search failed. The client
 * leaves out a filter on a field that the index does not have, and answers a
 * failed search with no results.
 */
export function useSearchClient(config: RelevanThemeConfig) {
  const [unavailable, setUnavailable] = useState(false);
  const client = useMemo(
    () =>
      withSearchFallback(
        createRelevanClient({
          apiBaseUrl: config.apiBaseUrl,
          orgSlug: config.orgSlug,
          indexName: config.indexName,
          publishableKey: config.publishableKey,
          integration: INTEGRATION_HEADER_VALUE,
        }),
        {
          storage: sessionStorageOrNull(),
          storageKey: `relevan-docusaurus:unknown-fields:${config.apiBaseUrl}/${config.orgSlug}/${config.indexName}`,
          onUnavailable: (error) => {
            reportUnavailable(error);
            setUnavailable(true);
          },
          onAvailable: () => {
            setUnavailable(false);
          },
        },
      ),
    [config],
  );
  return { client, unavailable };
}
