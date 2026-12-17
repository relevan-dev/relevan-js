import type { ConversionEvent } from "./shared.js";

import { useRelevanContext } from "./context.js";

/**
 * A function that reports a conversion through the route of the app's server,
 * such as on a signup button. The route ties it to the last click on
 * `objectId`. It never rejects, and resolves to false when the conversion was
 * not reported. A client on a publishable key cannot report a conversion.
 */
export function useReportConversion(index?: string): (event: ConversionEvent) => Promise<boolean> {
  const client = useRelevanContext().clientFor(index);
  return async (event) => {
    if (client.reportConversion === undefined) {
      console.warn(
        "@relevan-dev/vue: a publishable key cannot report a conversion. Report it from your server, such as with @relevan-dev/nuxt.",
      );
      return false;
    }
    return client.reportConversion(event);
  };
}
