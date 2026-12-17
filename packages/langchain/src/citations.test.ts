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
});
