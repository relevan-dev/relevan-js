/** The `themeConfig.relevan` of a Docusaurus site. */
export interface RelevanThemeConfig {
  /** The base URL of the Relevan API. Defaults to `https://api.relevan.dev`. */
  apiBaseUrl: string;
  /** The slug of the organization that owns the index. */
  orgSlug: string;
  /** The name of the index. */
  indexName: string;
  /** The publishable key of the index (`relevan_pub_...`), with the origins of the site in its allowed origins. */
  publishableKey: string;
  /**
   * Leaves out the pages of the other docs versions and the other locales of
   * the site. On by default. A page with no version, such as a blog post, stays in.
   */
  contextualSearch: boolean;
  /**
   * The body of the well-known file that proves control of the domain, such as
   * `relevan-verify=...`. The build writes it to `/.well-known/relevan-verify.txt`.
   */
  verification?: string;
  /** The placeholder of the search input. Defaults to "Search the docs". */
  placeholder?: string;
}

export const DEFAULT_API_BASE_URL = "https://api.relevan.dev";

const VERIFICATION_BODY = /^relevan-verify=\S+$/;
const MAX_VERIFICATION_BYTES = 1024;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function requiredText(config: Record<string, unknown>, name: string): string {
  const value = config[name];
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new Error(`themeConfig.relevan.${name} must be a non-empty string.`);
  }
  return value.trim();
}

function optionalText(config: Record<string, unknown>, name: string): string | undefined {
  const value = config[name];
  if (value === undefined) {
    return undefined;
  }
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new Error(`themeConfig.relevan.${name} must be a non-empty string when it is set.`);
  }
  return value.trim();
}

function readVerification(config: Record<string, unknown>): string | undefined {
  const body = optionalText(config, "verification");
  if (body === undefined) {
    return undefined;
  }
  if (
    !VERIFICATION_BODY.test(body) ||
    new TextEncoder().encode(body).length > MAX_VERIFICATION_BYTES
  ) {
    throw new Error(
      "themeConfig.relevan.verification must be the body of the well-known file, such as relevan-verify=..., as the domain of the index gives it in wellKnownFile.body.",
    );
  }
  return body;
}

function readApiBaseUrl(config: Record<string, unknown>): string {
  const value = optionalText(config, "apiBaseUrl") ?? DEFAULT_API_BASE_URL;
  try {
    const { protocol } = new URL(value);
    if (protocol === "http:" || protocol === "https:") {
      return value.replace(/\/+$/, "");
    }
  } catch {
    // The error below names the field.
  }
  throw new Error("themeConfig.relevan.apiBaseUrl must be an http or https URL.");
}

/** Reads and checks `themeConfig.relevan`. Throws an error that names the wrong field. */
export function parseThemeConfig(value: unknown): RelevanThemeConfig {
  if (!isRecord(value)) {
    throw new Error(
      "@relevan-dev/docusaurus needs themeConfig.relevan with orgSlug, indexName, and publishableKey.",
    );
  }
  const contextualSearch = value["contextualSearch"] ?? true;
  if (typeof contextualSearch !== "boolean") {
    throw new TypeError("themeConfig.relevan.contextualSearch must be true or false.");
  }
  const verification = readVerification(value);
  const placeholder = optionalText(value, "placeholder");
  return {
    apiBaseUrl: readApiBaseUrl(value),
    orgSlug: requiredText(value, "orgSlug"),
    indexName: requiredText(value, "indexName"),
    publishableKey: requiredText(value, "publishableKey"),
    contextualSearch,
    ...(verification === undefined ? {} : { verification }),
    ...(placeholder === undefined ? {} : { placeholder }),
  };
}
