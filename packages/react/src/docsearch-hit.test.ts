import { describe, expect, it } from "vitest";

import { mapHitToDocSearch } from "./docsearch-hit.js";
import { searchHit } from "./test-fixtures.js";

const UNSAFE_URLS = [
  // oxlint-disable-next-line eslint/no-script-url -- the test checks that this URL is refused
  "javascript:alert(document.domain)",
  " JavaScript:alert(1)",
  "data:text/html,<script>",
];

describe(mapHitToDocSearch, () => {
  it("maps the category, the title, the URL, and a snippet with the matched terms marked", () => {
    const hit = {
      ...searchHit("doc-1", {
        title: "Rotate a key",
        url: "https://docs.example.test/keys#rotate",
        category: "Guides",
        content: "Rotate the key   of an index. Keys rotate fast.",
      }),
      matchedTerms: ["rotate"],
    };

    const mapped = mapHitToDocSearch(hit);

    expect(mapped).toMatchObject({
      objectID: "doc-1",
      url: "https://docs.example.test/keys#rotate",
      url_without_anchor: "https://docs.example.test/keys",
      anchor: "rotate",
      type: "content",
      content: "<mark>Rotate</mark> the key of an index. Keys <mark>rotate</mark> fast.",
      hierarchy: { lvl0: "Guides", lvl1: "Rotate a key", lvl2: null },
    });
    expect(mapped?._snippetResult.hierarchy.lvl1.value).toBe("<mark>Rotate</mark> a key");
    expect(mapped?._snippetResult.content.value).toBe(mapped?.content);
  });

  it("cuts the content field to the snippet length", () => {
    const content = "word ".repeat(100);

    const mapped = mapHitToDocSearch(searchHit("doc-1", { title: "T", url: "/t", content }), {
      snippetLength: 20,
    });

    expect(mapped?.content).toBe("word word word word…");
  });

  it("reads the field names from the options", () => {
    const hit = searchHit("doc-1", {
      name: "Billing",
      link: "/billing",
      section: "Account",
      body: "Invoices and plans.",
    });

    const mapped = mapHitToDocSearch(hit, {
      fields: { title: "name", url: "link", category: "section", content: "body" },
    });

    expect(mapped).toMatchObject({
      url: "/billing",
      content: "Invoices and plans.",
      hierarchy: { lvl0: "Account", lvl1: "Billing" },
    });
  });

  it("falls back to the default category and to the hit id as the title", () => {
    const mapped = mapHitToDocSearch(searchHit("doc-9", { url: "/nine" }));

    expect(mapped).toMatchObject({
      type: "lvl1",
      content: null,
      hierarchy: { lvl0: "Results", lvl1: "doc-9" },
    });
  });

  it("uses the configured default category", () => {
    const mapped = mapHitToDocSearch(searchHit("doc-9", { url: "/nine" }), {
      defaultCategory: "Docs",
    });

    expect(mapped?.hierarchy.lvl0).toBe("Docs");
  });

  it("uses the highlight of the content field, and keeps only its mark tags", () => {
    const hit = {
      ...searchHit("doc-1", { title: "T", url: "/t", content: "unused" }),
      highlights: { content: ["the <em>key</em> & <script>x</script>"] },
    };

    expect(mapHitToDocSearch(hit)?.content).toBe(
      "the <mark>key</mark> &amp; &lt;script&gt;x&lt;/script&gt;",
    );
  });

  describe("a highlight that the API escaped", () => {
    function snippetOf(fragment: string): string | null | undefined {
      const hit = {
        ...searchHit("doc-1", { title: "T", url: "/t", content: "unused" }),
        highlights: { content: [fragment] },
      };
      return mapHitToDocSearch(hit)?.content;
    }

    it("escapes an apostrophe once", () => {
      expect(snippetOf("it&#39;s the <em>key</em>")).toBe("it&#039;s the <mark>key</mark>");
    });

    it("escapes an ampersand once", () => {
      expect(snippetOf("keys &amp; <em>tokens</em>")).toBe("keys &amp; <mark>tokens</mark>");
    });

    it("escapes a < in the text once, so it shows as text", () => {
      expect(snippetOf("when a &lt; b, <em>sort</em> &lt;b&gt;")).toBe(
        "when a &lt; b, <mark>sort</mark> &lt;b&gt;",
      );
    });

    it("keeps a highlighted word with escaped characters in a mark", () => {
      expect(snippetOf("the <em>O&#39;Brien</em> &quot;key&quot;")).toBe(
        "the <mark>O&#039;Brien</mark> &quot;key&quot;",
      );
    });

    it("shows escaped markup in the content as text, decoded only once", () => {
      expect(snippetOf("&lt;img src=x onerror=alert(1)&gt; &amp;lt;b&amp;gt;")).toBe(
        "&lt;img src=x onerror=alert(1)&gt; &amp;lt;b&amp;gt;",
      );
    });
  });

  it("escapes HTML in each value, because DocSearch renders them as HTML", () => {
    const attack = '<img src=x onerror="alert(1)">';
    const mapped = mapHitToDocSearch(
      searchHit("doc-1", { title: attack, url: "/t", category: attack, content: attack }),
    );
    const escaped = "&lt;img src=x onerror=&quot;alert(1)&quot;&gt;";

    expect(mapped?.hierarchy.lvl0).toBe(escaped);
    expect(mapped?.hierarchy.lvl1).toBe(escaped);
    expect(mapped?.content).toBe(escaped);
    expect(mapped?._snippetResult.hierarchy.lvl1.value).toBe(escaped);
  });

  it("leaves out a hit with no URL", () => {
    expect(mapHitToDocSearch(searchHit("doc-1", { title: "No page" }))).toBeUndefined();
  });

  it.each(UNSAFE_URLS)("leaves out a hit with the URL %s, which does not open a page", (url) => {
    expect(mapHitToDocSearch(searchHit("doc-1", { title: "Bad", url }))).toBeUndefined();
  });

  it.each(["https://docs.example.com/a#b", "/guides/setup", "guides/setup"])(
    "keeps a hit with the URL %s",
    (url) => {
      expect(mapHitToDocSearch(searchHit("doc-1", { title: "Page", url }))?.url).toBe(url);
    },
  );
});
