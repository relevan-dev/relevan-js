import { useRuntimeConfig, useState } from "#imports";

/** The `useState` key of the cookie choice. */
export const SESSION_COOKIE_STATE = "relevan-session-cookie";

function configuredSessionCookie(): boolean {
  const config: unknown = useRuntimeConfig().public;
  if (typeof config !== "object" || config === null || !("relevan" in config)) {
    return true;
  }
  const relevan: unknown = config.relevan;
  return (
    typeof relevan !== "object" ||
    relevan === null ||
    !("sessionCookie" in relevan) ||
    relevan.sessionCookie !== false
  );
}

/**
 * Whether the Relevan route keeps the session id in the `relevan_sid` cookie.
 * Set it to false when the reader declines cookies: the components then keep
 * the session id in `sessionStorage` for the tab, and the route sets no cookie.
 */
export function useRelevanSessionCookie() {
  return useState<boolean>(SESSION_COOKIE_STATE, configuredSessionCookie);
}
