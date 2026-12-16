import { describe, expect, it } from "vitest";

import { readScriptOptions, resolveOptions } from "./options.js";

describe(readScriptOptions, () => {
  it("reads the options and the mount point from the data attributes", () => {
    expect(
      readScriptOptions({
        relevanKey: "relevan_pub_test",
        relevanOrg: "acme",
        relevanIndex: "docs",
        relevanApi: "https://api.example.test",
        relevanTitleField: "name",
        relevanSize: "5",
        relevanMode: "autocomplete",
        relevanPlaceholder: "Search the docs",
        relevanShortcut: "off",
        relevanMount: "#nav",
      }),
    ).toEqual({
      options: {
        publishableKey: "relevan_pub_test",
        orgSlug: "acme",
        indexName: "docs",
        apiBaseUrl: "https://api.example.test",
        fields: { title: "name" },
        size: 5,
        mode: "autocomplete",
        placeholder: "Search the docs",
        shortcut: false,
      },
      mount: "#nav",
    });
  });

  it("needs the key, the organization, and the index", () => {
    expect(
      readScriptOptions({ relevanKey: "relevan_pub_test", relevanOrg: "acme" }),
    ).toBeUndefined();
  });

  it("drops a size or a mode that it does not know", () => {
    const parsed = readScriptOptions({
      relevanKey: "k",
      relevanOrg: "o",
      relevanIndex: "i",
      relevanSize: "-2",
      relevanMode: "fuzzy",
    });

    expect(parsed?.options).toEqual({ publishableKey: "k", orgSlug: "o", indexName: "i" });
  });
});

describe(resolveOptions, () => {
  it("searches in search mode by default, so the clicks tune the index", () => {
    expect(resolveOptions({ publishableKey: "k", orgSlug: "o", indexName: "i" })).toMatchObject({
      apiBaseUrl: "https://api.relevan.dev",
      mode: "search",
      size: 8,
      shortcut: true,
    });
  });
});
