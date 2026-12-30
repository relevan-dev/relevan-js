import type { SearchHit } from "@relevan-dev/client";

import { describe, expect, it } from "vitest";

import { mapDocusaurusHit, sitePath, siteHosts } from "./hit.js";

const HOSTS = siteHosts("https://docs.example.com/", "localhost:3000");

function hit(document: Record<string, unknown>): SearchHit {
  return {
    id: "page-1",
    score: 1,
    document,
    explanation: "",
    matchedFields: ["title"],
    matchedTerms: ["install"],
  };
}

describe(sitePath, () => {
  it("gives the path of a page of the site, with its query and hash", () => {
    expect(sitePath("https://docs.example.com/docs/install?x=1#npm", HOSTS)).toBe(
      "/docs/install?x=1#npm",
    );
    expect(sitePath("http://localhost:3000/docs/install", HOSTS)).toBe("/docs/install");
  });

  it("keeps a path with leading slashes on the site", () => {
    expect(sitePath("https://docs.example.com//evil.example.net/x", HOSTS)).toBe(
      "/evil.example.net/x",
    );
    expect(sitePath("https://docs.example.com///evil.example.net/x?a=1#b", HOSTS)).toBe(
      "/evil.example.net/x?a=1#b",
    );
  });

  it("keeps a URL of another host", () => {
    expect(sitePath("https://blog.example.com/post", HOSTS)).toBe("https://blog.example.com/post");
  });
});

describe(mapDocusaurusHit, () => {
  it("maps a sitemap page to a DocSearch hit on the path of the page", () => {
    const mapped = mapDocusaurusHit(
      hit({
        url: "https://docs.example.com/docs/install",
        title: "Install",
        body: "How to install the package.",
        section: "Getting started",
      }),
      HOSTS,
    );
    expect(mapped?.url).toBe("/docs/install");
    expect(mapped?.hierarchy.lvl0).toBe("Getting started");
    expect(mapped?.hierarchy.lvl1).toBe("Install");
    expect(mapped?.content).toBe("How to <mark>install</mark> the package.");
  });

  it("groups a page with no section by the first segment of its path", () => {
    const mapped = mapDocusaurusHit(
      hit({ url: "https://docs.example.com/blog/launch", title: "Launch", path_prefix: "blog" }),
      HOSTS,
    );
    expect(mapped?.hierarchy.lvl0).toBe("Blog");
  });

  it("leaves out a hit with no URL", () => {
    expect(mapDocusaurusHit(hit({ title: "No URL" }), HOSTS)).toBeUndefined();
  });
});
