import { describe, expect, it } from "vitest";

import { highlightParts, pageUrl, widgetHits } from "./hits.js";
import { searchHit } from "./test-fixtures.js";

describe(widgetHits, () => {
  it("keeps the position of each hit in the response when it leaves a hit out", () => {
    const rows = widgetHits([
      searchHit("no-url", { title: "No URL" }),
      searchHit("script", { title: "Bad", url: ["javascript", "alert(1)"].join(":") }),
      searchHit("keys", { title: "Rotate a key", url: "/docs/keys", content: "Rotate it." }),
    ]);

    expect(rows).toEqual([
      {
        objectId: "keys",
        position: 2,
        url: "/docs/keys",
        title: "Rotate a key",
        snippet: [{ text: "Rotate it.", marked: false }],
      },
    ]);
  });

  it("reads the fields that the options name, and falls back to the id for the title", () => {
    const [row] = widgetHits([searchHit("post-1", { link: "https://blog.example.test/1" })], {
      url: "link",
    });

    expect(row?.title).toBe("post-1");
    expect(row?.url).toBe("https://blog.example.test/1");
  });

  it("uses the highlight of the content field as the snippet", () => {
    const [row] = widgetHits([
      searchHit(
        "keys",
        { url: "/keys", content: "plain" },
        { content: ["Rotate the <em>key</em> now"] },
      ),
    ]);

    expect(row?.snippet).toEqual([
      { text: "Rotate the ", marked: false },
      { text: "key", marked: true },
      { text: " now", marked: false },
    ]);
  });

  it("reads the body field of a sitemap page when the document has no content field", () => {
    const [plain, highlighted] = widgetHits([
      searchHit("page-1", { url: "/a", body: "Install the widget." }),
      searchHit("page-2", { url: "/b", body: "plain" }, { body: ["Install the <em>widget</em>"] }),
    ]);

    expect(plain?.snippet).toEqual([{ text: "Install the widget.", marked: false }]);
    expect(highlighted?.snippet).toEqual([
      { text: "Install the ", marked: false },
      { text: "widget", marked: true },
    ]);
  });

  it("reads only the content field that the options name", () => {
    const [row] = widgetHits([searchHit("page-1", { url: "/a", body: "Body text" })], {
      content: "summary",
    });

    expect(row?.snippet).toEqual([]);
  });
});

describe(highlightParts, () => {
  it("decodes the text that the API escapes, so each character shows once", () => {
    expect(highlightParts("It&#39;s a <em>quote</em> &amp; a &lt;b&gt; tag")).toEqual([
      { text: "It's a ", marked: false },
      { text: "quote", marked: true },
      { text: " & a <b> tag", marked: false },
    ]);
  });

  it("decodes an escaped character in a highlighted word", () => {
    expect(highlightParts("Ask <em>O&#39;Brien</em> &#x26; <mark>R&amp;D</mark>")).toEqual([
      { text: "Ask ", marked: false },
      { text: "O'Brien", marked: true },
      { text: " & ", marked: false },
      { text: "R&D", marked: true },
    ]);
  });

  it("decodes in one pass and keeps an unknown entity as it is", () => {
    expect(highlightParts("&amp;lt;em&amp;gt; &nbsp; &#99999999;")).toEqual([
      { text: "&lt;em&gt; &nbsp; &#99999999;", marked: false },
    ]);
  });

  it("keeps markup that is not a highlight tag as text", () => {
    expect(highlightParts("<b>60</b> <mark>keys</mark>")).toEqual([
      { text: "<b>60</b> ", marked: false },
      { text: "keys", marked: true },
    ]);
  });
});

describe(pageUrl, () => {
  it("takes http, https, and relative URLs only", () => {
    expect(pageUrl("https://a.test/x")).toBe("https://a.test/x");
    expect(pageUrl("/docs#a")).toBe("/docs#a");
    expect(pageUrl("data:text/html,x")).toBeUndefined();
  });
});
