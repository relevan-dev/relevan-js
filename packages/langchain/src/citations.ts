// Finds the search results that an answer cites: by the link of the result,
// or by its id in brackets, such as [doc-12].

import type { SearchReference } from "./documents.js";

function withoutTrailingSlash(url: string): string {
  let end = url.length;
  while (end > 1 && url[end - 1] === "/") {
    end -= 1;
  }
  return url.slice(0, end);
}

/**
 * True when the text at `end` continues a URL, so the match before it is part
 * of a longer URL. A dot continues a URL only before a word character, so a
 * full stop after a link ends it.
 */
function continuesUrl(text: string, end: number): boolean {
  const character = text[end];
  if (character === undefined) {
    return false;
  }
  if (character === ".") {
    return /\w/.test(text[end + 1] ?? "");
  }
  return /[\w\-~/%?#=&+]/.test(character);
}

/** True when the text at `start` follows a character that a URL or a host name holds. */
function followsUrl(text: string, start: number): boolean {
  return /[\w.-]/.test(text[start - 1] ?? "");
}

/** True when the text holds `target` as a whole URL, not as a part of a longer one. */
function mentionsWhole(text: string, target: string, checkStart: boolean): boolean {
  let from = text.indexOf(target);
  while (from !== -1) {
    let end = from + target.length;
    while (text[end] === "/") {
      end += 1;
    }
    if (!continuesUrl(text, end) && !(checkStart && followsUrl(text, from))) {
      return true;
    }
    from = text.indexOf(target, from + 1);
  }
  return false;
}

/**
 * True when the text holds `url` as a whole URL, with its scheme or without
 * it, such as `docs.example.test/keys` for `https://docs.example.test/keys`.
 */
function mentionsUrl(text: string, url: string): boolean {
  const target = withoutTrailingSlash(url);
  const bare = target.replace(/^https?:\/\//i, "");
  if (mentionsWhole(text, target, false)) {
    return true;
  }
  return bare !== target && bare.includes(".") && mentionsWhole(text, bare, true);
}

/**
 * The results that `text` cites, among `references` in the order that the
 * searches ran. A result counts as cited when the text holds its URL as a
 * whole URL, with or without its scheme, or its id in brackets. A result that several searches returned
 * counts once, for the last of them.
 */
export function citedReferences(
  text: string,
  references: readonly SearchReference[],
): SearchReference[] {
  const cited = new Map<string, SearchReference>();
  for (const reference of references) {
    const byUrl =
      reference.url !== undefined && reference.url !== "" && mentionsUrl(text, reference.url);
    if (byUrl || text.includes(`[${reference.id}]`)) {
      const key = JSON.stringify([reference.index, reference.id]);
      cited.delete(key);
      cited.set(key, reference);
    }
  }
  return [...cited.values()];
}
