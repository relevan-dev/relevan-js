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

/** True for an absolute URL with a host, such as `https://docs.example.test/keys`. */
function isAbsoluteUrl(url: string): boolean {
  return /^[a-z][a-z0-9+.-]*:\/\/[^/?#\s]+/i.test(url);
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

/**
 * True when the text at `start` follows a character that a URL holds, so the
 * match is inside another URL, such as `https://a.test/?next=https://b.test`.
 */
function followsUrl(text: string, start: number): boolean {
  return /[\w.\-~/%?#=&+:@]/.test(text[start - 1] ?? "");
}

/** True when the text holds `target` as a whole URL, not as a part of a longer one. */
function mentionsWhole(text: string, target: string): boolean {
  let from = text.indexOf(target);
  while (from !== -1) {
    let end = from + target.length;
    while (text[end] === "/") {
      end += 1;
    }
    if (!continuesUrl(text, end) && !followsUrl(text, from)) {
      return true;
    }
    from = text.indexOf(target, from + 1);
  }
  return false;
}

/**
 * True when the text holds `url` as a whole URL, with its scheme or without
 * it, such as `docs.example.test/keys` for `https://docs.example.test/keys`.
 * Only an absolute URL with a host counts, so a relative link such as
 * `/pricing` never does.
 */
function mentionsUrl(text: string, url: string): boolean {
  if (!isAbsoluteUrl(url)) {
    return false;
  }
  const target = withoutTrailingSlash(url);
  const bare = target.replace(/^https?:\/\//i, "");
  if (mentionsWhole(text, target)) {
    return true;
  }
  return bare !== target && (bare.split("/")[0] ?? "").includes(".") && mentionsWhole(text, bare);
}

/**
 * The tokens that the text writes in brackets: `[a, b]` gives `a` and `b`.
 * The text of a Markdown link, `[label](url)`, is not a citation.
 */
function bracketTokens(text: string): Set<string> {
  const tokens = new Set<string>();
  for (const match of text.matchAll(/\[([^[\]\n]+)\](?!\()/g)) {
    for (const part of (match[1] ?? "").split(/[,;]/)) {
      const token = part.trim();
      if (token !== "") {
        tokens.add(token);
      }
    }
  }
  return tokens;
}

/**
 * True when the text cites the id `id` in brackets. The model sees the id of
 * each result, but it may still number the results as footnotes. So `[n]`
 * cites the id `n` only when no other result is the n-th that the model saw,
 * by its rank in its search or in the order of the searches.
 */
function citesId(
  tokens: ReadonlySet<string>,
  id: string,
  ranked: readonly { id: string; position: number }[],
): boolean {
  if (!tokens.has(id)) {
    return false;
  }
  if (!/^\d+$/.test(id)) {
    return true;
  }
  const number = Number(id);
  return ranked.every(
    (result, index) => result.id === id || (result.position !== number - 1 && index !== number - 1),
  );
}

/**
 * The results that `text` cites, among `references` in the order that the
 * searches ran. A result counts as cited when the text holds its absolute URL
 * as a whole URL, with or without its scheme, or its id as a whole token in
 * brackets, such as `[doc-12]` or `[doc-12, doc-14]`. A result that several
 * searches returned counts once, for the last of them.
 */
export function citedReferences(
  text: string,
  references: readonly SearchReference[],
): SearchReference[] {
  const tokens = bracketTokens(text);
  const cited = new Map<string, SearchReference>();
  for (const reference of references) {
    const byUrl = reference.url !== undefined && mentionsUrl(text, reference.url);
    if (byUrl || citesId(tokens, reference.id, references)) {
      const key = JSON.stringify([reference.index, reference.id]);
      cited.delete(key);
      cited.set(key, reference);
    }
  }
  return [...cited.values()];
}
