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
        relevanMinQueryLength: "3",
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
        minQueryLength: 3,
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
      relevanMinQueryLength: "two",
    });

    expect(parsed?.options).toEqual({ publishableKey: "k", orgSlug: "o", indexName: "i" });
  });
});

describe(resolveOptions, () => {
  it("sets no mode by default, so the widget types in autocomplete and submits in search", () => {
    const resolved = resolveOptions({ publishableKey: "k", orgSlug: "o", indexName: "i" });

    expect(resolved).toMatchObject({
      apiBaseUrl: "https://api.relevan.dev",
      size: 8,
      minQueryLength: 2,
      shortcut: true,
    });
    expect(resolved.mode).toBeUndefined();
  });

  it("keeps a minimum query length of 0", () => {
    expect(
      readScriptOptions({
        relevanKey: "k",
        relevanOrg: "o",
        relevanIndex: "i",
        relevanMinQueryLength: "0",
      })?.options.minQueryLength,
    ).toBe(0);
  });
});
