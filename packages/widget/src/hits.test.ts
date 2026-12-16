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
});

describe(highlightParts, () => {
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
