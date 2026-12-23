import { describe, expect, it } from "vitest";

import type { SearchReference } from "./documents.js";

import { citedReferences } from "./citations.js";

function reference(id: string, url?: string, queryId = "q-1"): SearchReference {
  return { index: "docs", queryId, id, position: 0, ...(url === undefined ? {} : { url }) };
}

const KEYS = reference("doc-1", "https://docs.example.test/keys");

describe("the citations of an answer", () => {
  it("finds a whole URL, also before a full stop or with a trailing slash", () => {
    expect(citedReferences("See https://docs.example.test/keys.", [KEYS])).toEqual([KEYS]);
    expect(citedReferences("See https://docs.example.test/keys/ now", [KEYS])).toEqual([KEYS]);
    expect(citedReferences("(https://docs.example.test/keys)", [KEYS])).toEqual([KEYS]);
  });

  it("does not take the start of a longer URL", () => {
    expect(citedReferences("https://docs.example.test/keys/rotate", [KEYS])).toEqual([]);
    expect(citedReferences("https://docs.example.test/keys.html", [KEYS])).toEqual([]);
    expect(citedReferences("https://docs.example.test/keys?tab=2", [KEYS])).toEqual([]);
  });

  it("finds a URL without its scheme, and not inside a longer host", () => {
    expect(citedReferences("Sources: [docs.example.test/keys]", [KEYS])).toEqual([KEYS]);
    expect(citedReferences("See mydocs.example.test/keys", [KEYS])).toEqual([]);
    expect(citedReferences("See docs.example.test/keys/rotate", [KEYS])).toEqual([]);
  });

  it("finds an id in brackets, and not a bare id", () => {
    const billing = reference("doc-3");
    expect(citedReferences("Billing [doc-3].", [billing])).toEqual([billing]);
    expect(citedReferences("Billing doc-3.", [billing])).toEqual([]);
  });

  it("counts a result that several searches returned once, for the last search", () => {
    const first = reference("doc-1", undefined, "q-1");
    const second = reference("doc-1", undefined, "q-2");
    expect(citedReferences("[doc-1]", [first, second])).toEqual([second]);
  });

  describe("with numeric ids", () => {
    // Ranked with the ids 3, 1, 2: the 1st result is id 3, not id 1.
    const ranked = (ids: string[]) => ids.map((id, position) => ({ ...reference(id), position }));

    it("does not take a footnote number for the result with that id", () => {
      expect(citedReferences("Velvet is used [1].", ranked(["3", "1", "2"]))).toEqual([]);
      expect(citedReferences("Velvet is used [1, 2].", ranked(["3", "1", "2"]))).toEqual([]);
    });

    it("finds a numeric id that is also its rank", () => {
      const inOrder = ranked(["1", "2", "3"]);
      expect(citedReferences("Velvet is used [2].", inOrder)).toEqual([inOrder[1]]);
    });

    it("finds a numeric id past the number of results", () => {
      const refs = ranked(["3", "1", "17"]);
      expect(citedReferences("See [17].", refs)).toEqual([refs[2]]);
    });
  });

  it("finds an id in brackets as a whole token only", () => {
    const a = reference("doc-1");
    const c = reference("doc-3");
    expect(citedReferences("Use [doc-1, doc-3].", [a, c])).toEqual([a, c]);
    expect(citedReferences("Use [doc-1-old] or [xdoc-3].", [a, c])).toEqual([]);
    expect(citedReferences("Read [doc-1](https://elsewhere.example.test/1).", [a])).toEqual([]);
  });

  it("finds a URL only when it is absolute, with a host", () => {
    const answer = "See https://other.example.test/pricing for a plan, a page, and /pricing.";
    for (const url of ["/pricing", "/", "a", "pricing", "docs.example.test/keys"]) {
      expect(citedReferences(answer, [reference("x", url)])).toEqual([]);
    }
  });

  it("does not find a URL inside another link", () => {
    const answer = "See https://other.example.test/?next=https://docs.example.test/keys";
    expect(citedReferences(answer, [KEYS])).toEqual([]);
    expect(
      citedReferences("See https://other.example.test/docs.example.test/keys", [KEYS]),
    ).toEqual([]);
  });
});
