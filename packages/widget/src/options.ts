import {
  DEFAULT_MIN_QUERY_LENGTH,
  type SearchFilter,
  type SearchRequest,
} from "@relevan-dev/client";

import type { WidgetFields } from "./hits.js";

/** The API that the widget calls when no `apiBaseUrl` is given. */
export const DEFAULT_API_BASE_URL = "https://api.relevan.dev";

/** The options of the widget. Only the key, the organization, and the index are required. */
export interface WidgetOptions {
  /** The publishable key of the index, `relevan_pub_...`. It is not a secret. */
  publishableKey: string;
  /** The slug of the organization that owns the index. */
  orgSlug: string;
  /** The name of the index. */
  indexName: string;
  /** The base URL of the Relevan API. Defaults to `https://api.relevan.dev`. */
  apiBaseUrl?: string;
  /** The document fields of the title, the URL, and the snippet. */
  fields?: WidgetFields;
  /** The filters of each search. */
  filters?: SearchFilter[];
  /**
   * The search mode as the reader types. Defaults to `autocomplete`: it
   * matches the start of each word, with no model calls. On an index with no
   * autocomplete field, the widget falls back to `search`. Enter with no
   * highlighted result always runs a full search in mode `search`, whose
   * clicks tune the index.
   */
  mode?: SearchRequest["mode"];
  /** The fewest characters before the widget searches as the reader types. Defaults to 2. */
  minQueryLength?: number;
  /** The most results to show. Defaults to 8. */
  size?: number;
  /** The text of the search button and the input. Defaults to "Search". */
  placeholder?: string;
  /** Opens the modal on Ctrl+K, Cmd+K, and `/`. Defaults to true. */
  shortcut?: boolean;
  /** The wait after the last keystroke before a search, in milliseconds. Defaults to 150. */
  debounceMs?: number;
  /** Opens the URL of a result that the reader picks with Enter. Defaults to `window.location.assign`. */
  navigate?: (url: string) => void;
  /** The fetch function. Defaults to the global `fetch`. */
  fetch?: typeof fetch;
}

/** The options with their defaults applied. */
export type ResolvedOptions = Required<
  Omit<WidgetOptions, "fields" | "filters" | "mode" | "navigate" | "fetch">
> &
  Pick<WidgetOptions, "fields" | "filters" | "mode" | "navigate" | "fetch">;

export function resolveOptions(options: WidgetOptions): ResolvedOptions {
  return {
    ...options,
    apiBaseUrl: options.apiBaseUrl ?? DEFAULT_API_BASE_URL,
    size: options.size ?? 8,
    minQueryLength: options.minQueryLength ?? DEFAULT_MIN_QUERY_LENGTH,
    placeholder: options.placeholder ?? "Search",
    shortcut: options.shortcut ?? true,
    debounceMs: options.debounceMs ?? 150,
  };
}

/** The options of a script tag, and where to put the search button. */
export interface ScriptOptions {
  options: WidgetOptions;
  /** The CSS selector of the element that gets the search button, from `data-relevan-mount`. */
  mount?: string;
}

function positiveInteger(value: string | undefined): number | undefined {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : undefined;
}

function nonNegativeInteger(value: string | undefined): number | undefined {
  const parsed = value === undefined || value === "" ? Number.NaN : Number(value);
  return Number.isInteger(parsed) && parsed >= 0 ? parsed : undefined;
}

/**
 * Reads the options from the `data-relevan-*` attributes of the script tag.
 * Returns undefined when the key, the organization, or the index is missing.
 */
export function readScriptOptions(data: DOMStringMap): ScriptOptions | undefined {
  const { relevanKey, relevanOrg, relevanIndex } = data;
  if (!relevanKey || !relevanOrg || !relevanIndex) {
    return undefined;
  }
  const fields: WidgetFields = {
    ...(data["relevanTitleField"] ? { title: data["relevanTitleField"] } : {}),
    ...(data["relevanUrlField"] ? { url: data["relevanUrlField"] } : {}),
    ...(data["relevanContentField"] ? { content: data["relevanContentField"] } : {}),
  };
  const size = positiveInteger(data["relevanSize"]);
  const mode = data["relevanMode"];
  const minQueryLength = nonNegativeInteger(data["relevanMinQueryLength"]);
  const options: WidgetOptions = {
    publishableKey: relevanKey,
    orgSlug: relevanOrg,
    indexName: relevanIndex,
    ...(data["relevanApi"] ? { apiBaseUrl: data["relevanApi"] } : {}),
    ...(Object.keys(fields).length > 0 ? { fields } : {}),
    ...(size === undefined ? {} : { size }),
    ...(mode === "search" || mode === "autocomplete" ? { mode } : {}),
    ...(minQueryLength === undefined ? {} : { minQueryLength }),
    ...(data["relevanPlaceholder"] ? { placeholder: data["relevanPlaceholder"] } : {}),
    ...(data["relevanShortcut"] === "off" ? { shortcut: false } : {}),
  };
  return { options, ...(data["relevanMount"] ? { mount: data["relevanMount"] } : {}) };
}
