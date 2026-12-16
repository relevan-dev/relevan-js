import { describe, expect, it } from "vitest";

import { publicIndexUrl } from "./urls.js";

describe(publicIndexUrl, () => {
  it("drops the trailing slashes of the base URL and encodes the names", () => {
    expect(
      publicIndexUrl({
        apiBaseUrl: "https://api.example.test//",
        orgSlug: "a b",
        indexName: "docs",
      }),
    ).toBe("https://api.example.test/v1/public/a%20b/indexes/docs");
  });

  it("stays fast on a base URL with many slashes", () => {
    const apiBaseUrl = `https://api.example.test${"/".repeat(100_000)}x`;
    expect(publicIndexUrl({ apiBaseUrl, orgSlug: "acme", indexName: "docs" })).toMatch(
      /x\/v1\/public/,
    );
  });
});
