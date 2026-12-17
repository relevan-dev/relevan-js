import { afterEach, describe, expect, it, vi } from "vitest";

import { defaultIndex, relevanServerConfig, useRelevanServer } from "./runtime/server/config.js";
import { jsonResponse, requestUrl, searchResponse } from "./test-fixtures.js";
import { setRuntimeConfig } from "./test-stubs/imports.js";
import { VERSION } from "./version.js";

describe(useRelevanServer, () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    setRuntimeConfig({});
  });

  it("configures the server client from the runtime config, with the nuxt integration label", async () => {
    setRuntimeConfig({
      relevan: { apiKey: "relevan_read_rc", org: "acme", apiUrl: "https://api.example.test" },
    });
    const fetchMock = vi.fn<typeof fetch>(async () =>
      jsonResponse(searchResponse([], { queryId: "q" })),
    );

    await useRelevanServer(undefined, { fetch: fetchMock }).search("docs", { query: "a" });

    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(url === undefined ? "" : requestUrl(url)).toBe(
      "https://api.example.test/v1/acme/indexes/docs/search",
    );
    expect(new Headers(init?.headers).get("x-api-key")).toBe("relevan_read_rc");
    expect(new Headers(init?.headers).get("x-relevan-integration")).toBe(`nuxt/${VERSION}`);
  });

  it("falls back to RELEVAN_* in the environment, as @relevan-dev/next reads it", () => {
    vi.stubEnv("RELEVAN_API_KEY", "relevan_read_env");
    vi.stubEnv("RELEVAN_ORG", "acme");
    vi.stubEnv("RELEVAN_INDEX", "docs");
    setRuntimeConfig({ relevan: { apiKey: "", org: "", apiUrl: "", index: "" } });

    expect(relevanServerConfig()).toMatchObject({ apiKey: "relevan_read_env", org: "acme" });
    expect(defaultIndex()).toBe("docs");
  });

  it("names the missing key", () => {
    vi.stubEnv("RELEVAN_API_KEY", "");
    setRuntimeConfig({ relevan: { org: "acme" } });

    expect(() => useRelevanServer()).toThrow(/NUXT_RELEVAN_API_KEY or RELEVAN_API_KEY/u);
  });
});
