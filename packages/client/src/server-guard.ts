/** The message of the error that the server entry throws in a browser. */
export const BROWSER_IMPORT_MESSAGE =
  "@relevan-dev/client/server holds a secret API key and must not run in a browser. Import it only in server code, or use createRelevanClient with a publishable key in the page.";

/** True in a browser page, where a secret key would be public. */
export function isBrowser(): boolean {
  return typeof window !== "undefined" && typeof document !== "undefined";
}
