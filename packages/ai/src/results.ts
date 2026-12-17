import type { SearchHit } from "@relevan-dev/client/server";

import type { RelevanToolResult } from "./search-output.js";

/** How the search tool turns a hit into a result for the model. */
export interface ResultOptions {
  /** The document fields to give the model. Defaults to every field. */
  fields?: string[];
  /** The field that holds the link of a document. Defaults to the first of `url`, `link`, `href`, `permalink`, and `path`. */
  urlField?: string;
  /** The field that holds the title of a document. Defaults to `title`, then `name`. */
  titleField?: string;
  /** The longest text of one field, in characters. Longer text is cut. Defaults to 2000. */
  maxFieldLength?: number;
}

const URL_FIELDS = ["url", "link", "href", "permalink", "path"];
const TITLE_FIELDS = ["title", "name"];
const DEFAULT_MAX_FIELD_LENGTH = 2000;

function firstText(document: Record<string, unknown>, fields: string[]): string | undefined {
  for (const field of fields) {
    const value = document[field];
    if (typeof value === "string" && value.length > 0) {
      return value;
    }
  }
  return undefined;
}

function cut(value: unknown, maxLength: number): unknown {
  if (typeof value === "string") {
    return value.length > maxLength ? `${value.slice(0, maxLength)}…` : value;
  }
  if (Array.isArray(value)) {
    return value.map((item) => cut(item, maxLength));
  }
  return value;
}

/** The result that the model sees for one hit. */
export function toolResult(
  hit: SearchHit,
  position: number,
  options: ResultOptions,
): RelevanToolResult {
  const maxLength = options.maxFieldLength ?? DEFAULT_MAX_FIELD_LENGTH;
  const fields = options.fields ?? Object.keys(hit.document);
  const document: Record<string, unknown> = {};
  for (const field of fields) {
    if (field in hit.document) {
      document[field] = cut(hit.document[field], maxLength);
    }
  }
  const url = firstText(hit.document, options.urlField ? [options.urlField] : URL_FIELDS);
  const title = firstText(hit.document, options.titleField ? [options.titleField] : TITLE_FIELDS);
  return {
    id: hit.id,
    position,
    ...(url === undefined ? {} : { url }),
    ...(title === undefined ? {} : { title }),
    document,
    ...(hit.highlights && Object.keys(hit.highlights).length > 0
      ? { highlights: hit.highlights }
      : {}),
  };
}
