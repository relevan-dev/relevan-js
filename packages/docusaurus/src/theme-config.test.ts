import { describe, expect, it } from "vitest";

import { DEFAULT_API_BASE_URL, parseThemeConfig } from "./theme-config.js";

const REQUIRED = { orgSlug: "acme", indexName: "docs", publishableKey: "relevan_pub_test" };

describe(parseThemeConfig, () => {
  it("fills in the defaults", () => {
    expect(parseThemeConfig(REQUIRED)).toEqual({
      ...REQUIRED,
      apiBaseUrl: DEFAULT_API_BASE_URL,
      contextualSearch: true,
    });
  });

  it("keeps the optional fields and drops a trailing slash of the API URL", () => {
    expect(
      parseThemeConfig({
        ...REQUIRED,
        apiBaseUrl: "http://localhost:3001/",
        contextualSearch: false,
        verification: "relevan-verify=abc123",
        placeholder: "Search Acme",
      }),
    ).toEqual({
      ...REQUIRED,
      apiBaseUrl: "http://localhost:3001",
      contextualSearch: false,
      verification: "relevan-verify=abc123",
      placeholder: "Search Acme",
    });
  });

  it("names the missing field", () => {
    expect(() => parseThemeConfig({ ...REQUIRED, indexName: "" })).toThrow(
      "themeConfig.relevan.indexName",
    );
    expect(() => parseThemeConfig(undefined)).toThrow("needs themeConfig.relevan");
  });

  it("refuses a verification body that is not the well-known file body", () => {
    expect(() => parseThemeConfig({ ...REQUIRED, verification: "abc123" })).toThrow(
      "wellKnownFile.body",
    );
    expect(() =>
      parseThemeConfig({ ...REQUIRED, verification: `relevan-verify=${"a".repeat(1100)}` }),
    ).toThrow("wellKnownFile.body");
  });

  it("refuses an API URL that is not http or https", () => {
    expect(() => parseThemeConfig({ ...REQUIRED, apiBaseUrl: "ftp://example.com" })).toThrow(
      "apiBaseUrl",
    );
  });
});
