import type { SearchHit } from "@relevan-dev/client";

/** The document fields that the default mapping reads. */
export interface DocSearchFieldNames {
  /** The title of the result. Defaults to `title`. */
  title?: string;
  /** The URL of the page. Defaults to `url`. A hit with no URL is left out. */
  url?: string;
  /** The group of the result in the modal. Defaults to `category`. */
  category?: string;
  /** The text for the snippet. Defaults to `content`. */
  content?: string;
}

/** The options of `mapHitToDocSearch`. */
export interface DocSearchMappingOptions {
  fields?: DocSearchFieldNames;
  /** The group of a result with no category. Defaults to "Results". */
  defaultCategory?: string;
  /** The length of a snippet cut from the content field. Defaults to 200. */
  snippetLength?: number;
}

/** A text value as DocSearch reads it from `_highlightResult` and `_snippetResult`. */
export interface DocSearchHighlightValue {
  value: string;
  matchLevel: "full" | "none" | "partial";
  matchedWords: string[];
}

type Levels<T> = Record<"lvl0" | "lvl1" | "lvl2" | "lvl3" | "lvl4" | "lvl5" | "lvl6", T>;

/**
 * A hit in the shape that DocSearch renders. Each text value is HTML: DocSearch
 * renders it with `dangerouslySetInnerHTML`, so the mapping escapes the text and
 * only adds `<mark>` tags.
 */
export interface RelevanDocSearchHit {
  objectID: string;
  url: string;
  url_without_anchor: string;
  anchor: string | null;
  type: "content" | "lvl1";
  content: string | null;
  hierarchy: { lvl0: string; lvl1: string } & Omit<Levels<string | null>, "lvl0" | "lvl1">;
  _highlightResult: {
    content: DocSearchHighlightValue;
    hierarchy: Levels<DocSearchHighlightValue>;
    hierarchy_camel: Levels<DocSearchHighlightValue>[];
  };
  _snippetResult: {
    content: DocSearchHighlightValue;
    hierarchy: Levels<DocSearchHighlightValue>;
    hierarchy_camel: Levels<DocSearchHighlightValue>[];
  };
}

const DEFAULT_FIELDS: Required<DocSearchFieldNames> = {
  title: "title",
  url: "url",
  category: "category",
  content: "content",
};

const HTML_ESCAPES: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#039;",
};

/** Escapes text for HTML, with the entities that DocSearch decodes in its breadcrumbs. */
export function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (character) => HTML_ESCAPES[character] ?? character);
}

function textField(document: Record<string, unknown>, field: string): string | undefined {
  const value = document[field];
  if (typeof value === "string") {
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : undefined;
  }
  if (typeof value === "number") {
    return String(value);
  }
  if (Array.isArray(value)) {
    const first: unknown = value[0];
    return typeof first === "string" && first.trim().length > 0 ? first.trim() : undefined;
  }
  return undefined;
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
 * Turns a highlight fragment of the API into HTML with `<mark>` tags. The API
 * escapes the text of a fragment, so the text is decoded and then escaped
 * again: each character is escaped once, and any other markup in the fragment
 * shows as text.
 */
function highlightHtml(fragment: string): string {
  const parts = fragment.split(MARK_TAG);
  const tags = fragment.match(MARK_TAG) ?? [];
  return parts
    .map((part, index) => {
      const tag = tags[index];
      const text = escapeHtml(decodeEntities(part));
      if (tag === undefined) {
        return text;
      }
      return `${text}${tag.startsWith("</") ? "</mark>" : "<mark>"}`;
    })
    .join("");
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Escapes the text and marks each whole matched term. */
function markTerms(text: string, terms: readonly string[]): string {
  const words = terms.filter((term) => term.trim().length > 0).map(escapeRegExp);
  if (words.length === 0) {
    return escapeHtml(text);
  }
  const pattern = new RegExp(`(?<![\\p{L}\\p{N}])(${words.join("|")})(?![\\p{L}\\p{N}])`, "giu");
  return text
    .split(pattern)
    .map((part, index) => (index % 2 === 1 ? `<mark>${escapeHtml(part)}</mark>` : escapeHtml(part)))
    .join("");
}

function cut(text: string, length: number): string {
  const characters = Array.from(text.replace(/\s+/g, " "));
  if (characters.length <= length) {
    return characters.join("");
  }
  return `${characters.slice(0, length).join("").trimEnd()}…`;
}

function highlightValue(value: string): DocSearchHighlightValue {
  const marked = value.includes("<mark>");
  return { value, matchLevel: marked ? "full" : "none", matchedWords: [] };
}

function snippetHtml(hit: SearchHit, field: string, snippetLength: number): string | undefined {
  const fragment = hit.highlights?.[field]?.[0];
  if (fragment !== undefined) {
    return highlightHtml(fragment);
  }
  const content = textField(hit.document, field);
  return content === undefined
    ? undefined
    : markTerms(cut(content, snippetLength), hit.matchedTerms);
}

/**
 * The URL when it opens a page: an http or https URL, or a URL relative to
 * the page. A document can hold any text, so a `javascript:` or `data:` URL
 * is refused. DocSearch puts the URL in a link and opens it on Enter.
 */
function pageUrl(url: string): string | undefined {
  try {
    const { protocol } = new URL(url, "https://relative.invalid/");
    return protocol === "http:" || protocol === "https:" ? url : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Maps a Relevan hit to a DocSearch hit. The category is `hierarchy.lvl0`, and the
 * title is `hierarchy.lvl1`. The snippet is the first highlight of the content
 * field, or the start of the content field with the matched terms marked.
 * Returns undefined for a hit with no URL or with a URL that does not open a
 * page, because DocSearch cannot open it.
 */
export function mapHitToDocSearch(
  hit: SearchHit,
  options: DocSearchMappingOptions = {},
): RelevanDocSearchHit | undefined {
  const fields = { ...DEFAULT_FIELDS, ...options.fields };
  const rawUrl = textField(hit.document, fields.url);
  const url = rawUrl === undefined ? undefined : pageUrl(rawUrl);
  if (url === undefined) {
    return undefined;
  }
  const category = escapeHtml(
    textField(hit.document, fields.category) ?? options.defaultCategory ?? "Results",
  );
  const titleText = textField(hit.document, fields.title) ?? hit.id;
  const title = escapeHtml(titleText);
  const markedTitle = markTerms(titleText, hit.matchedTerms);
  const snippet = snippetHtml(hit, fields.content, options.snippetLength ?? 200);
  const hashIndex = url.indexOf("#");
  const levels = (lvl0: string, lvl1: string): Levels<DocSearchHighlightValue> => ({
    lvl0: highlightValue(lvl0),
    lvl1: highlightValue(lvl1),
    lvl2: highlightValue(""),
    lvl3: highlightValue(""),
    lvl4: highlightValue(""),
    lvl5: highlightValue(""),
    lvl6: highlightValue(""),
  });
  const result = {
    content: highlightValue(snippet ?? ""),
    hierarchy: levels(category, markedTitle),
    hierarchy_camel: [levels(category, markedTitle)],
  };
  return {
    objectID: hit.id,
    url,
    url_without_anchor: hashIndex === -1 ? url : url.slice(0, hashIndex),
    anchor: hashIndex === -1 ? null : url.slice(hashIndex + 1),
    type: snippet === undefined ? "lvl1" : "content",
    content: snippet ?? null,
    hierarchy: {
      lvl0: category,
      lvl1: title,
      lvl2: null,
      lvl3: null,
      lvl4: null,
      lvl5: null,
      lvl6: null,
    },
    _highlightResult: result,
    _snippetResult: result,
  };
}
