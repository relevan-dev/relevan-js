// Turns the hits of a search into the rows of the widget. The rows hold plain
// text and marked ranges, never HTML, so a document cannot inject markup.

import type { SearchHit } from "@relevan-dev/client";

/** The document fields that the widget reads. */
export interface WidgetFields {
  /** The title of the result. Defaults to `title`. */
  title?: string;
  /** The URL of the page. Defaults to `url`. A hit with no URL is left out. */
  url?: string;
  /** The text for the snippet. Defaults to `content`, then `body`, the field of a sitemap source. */
  content?: string;
}

/** A piece of text, marked when it matched the query. */
export interface TextPart {
  text: string;
  marked: boolean;
}

/** One row of the result list. */
export interface WidgetHit {
  objectId: string;
  /** The 0-based position of the hit in the search response, which a click reports. */
  position: number;
  url: string;
  title: string;
  snippet: TextPart[];
}

export const DEFAULT_FIELDS: Required<WidgetFields> = {
  title: "title",
  url: "url",
  content: "content",
};

/** The snippet field of a sitemap source, read when the default `content` field is missing. */
const BODY_FIELD = "body";

const SNIPPET_LENGTH = 160;

function textField(document: Record<string, unknown>, field: string): string | undefined {
  const value = document[field];
  const first: unknown = Array.isArray(value) ? value[0] : value;
  if (typeof first === "number") {
    return String(first);
  }
  if (typeof first !== "string") {
    return undefined;
  }
  const trimmed = first.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

/**
 * The URL when it opens a page: an http or https URL, or a URL relative to the
 * page. A document can hold any text, so a `javascript:` or `data:` URL is refused.
 */
export function pageUrl(url: string): string | undefined {
  try {
    const { protocol } = new URL(url, "https://relative.invalid/");
    return protocol === "http:" || protocol === "https:" ? url : undefined;
  } catch {
    return undefined;
  }
}

const NAMED_ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
};

const ENTITY = /&(?:#(\d{1,7})|#x([\da-f]{1,6})|(amp|lt|gt|quot|apos));/gi;

function codePointText(codePoint: number, entity: string): string {
  return codePoint <= 0x10_ff_ff ? String.fromCodePoint(codePoint) : entity;
}

/**
 * Decodes the entities of escaped text in one pass, so `&amp;lt;` gives `&lt;`
 * and not `<`. An unknown entity stays as it is.
 */
function decodeEntities(html: string): string {
  return html.replace(
    ENTITY,
    (entity, decimal: string | undefined, hex: string | undefined, name: string | undefined) => {
      if (decimal !== undefined) {
        return codePointText(Number.parseInt(decimal, 10), entity);
      }
      if (hex !== undefined) {
        return codePointText(Number.parseInt(hex, 16), entity);
      }
      return NAMED_ENTITIES[name?.toLowerCase() ?? ""] ?? entity;
    },
  );
}

const MARK_TAG = /<\/?(?:em|mark)>/g;

/**
 * Splits a highlight fragment of the API on its `<em>` or `<mark>` tags. The
 * API escapes the text of a fragment, so each part is decoded to plain text,
 * which the view renders as a text node. Any other markup stays text.
 */
export function highlightParts(fragment: string): TextPart[] {
  const parts: TextPart[] = [];
  let marked = false;
  let start = 0;
  for (const match of fragment.matchAll(MARK_TAG)) {
    const text = fragment.slice(start, match.index);
    if (text.length > 0) {
      parts.push({ text: decodeEntities(text), marked });
    }
    marked = !match[0].startsWith("</");
    start = match.index + match[0].length;
  }
  const rest = fragment.slice(start);
  if (rest.length > 0) {
    parts.push({ text: decodeEntities(rest), marked });
  }
  return parts;
}

function cut(text: string): string {
  const characters = Array.from(text.replace(/\s+/g, " "));
  if (characters.length <= SNIPPET_LENGTH) {
    return characters.join("");
  }
  return `${characters.slice(0, SNIPPET_LENGTH).join("").trimEnd()}…`;
}

/** Maps the hits of one response to rows. A hit with no URL, or a URL that opens no page, is left out. */
export function widgetHits(hits: readonly SearchHit[], fields: WidgetFields = {}): WidgetHit[] {
  const names = { ...DEFAULT_FIELDS, ...fields };
  const snippetFields =
    fields.content === undefined ? [names.content, BODY_FIELD] : [names.content];
  return hits.flatMap((hit, position) => {
    const rawUrl = textField(hit.document, names.url);
    const url = rawUrl === undefined ? undefined : pageUrl(rawUrl);
    if (url === undefined) {
      return [];
    }
    const field =
      snippetFields.find((name) => textField(hit.document, name) !== undefined) ?? names.content;
    const fragment = hit.highlights?.[field]?.[0];
    const content = textField(hit.document, field);
    let snippet: TextPart[] = [];
    if (fragment !== undefined) {
      snippet = highlightParts(fragment);
    } else if (content !== undefined) {
      snippet = [{ text: cut(content), marked: false }];
    }
    return [
      {
        objectId: hit.id,
        position,
        url,
        title: textField(hit.document, names.title) ?? hit.id,
        snippet,
      },
    ];
  });
}
