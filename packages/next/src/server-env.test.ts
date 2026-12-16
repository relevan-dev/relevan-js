import { afterEach, describe, expect, it, vi } from "vitest";

import { defaultIndex, relevan } from "./server-env.js";
import { VERSION } from "./version.js";

describe(relevan, () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("configures the server client from the environment, with the next integration label", () => {
    vi.stubEnv("RELEVAN_API_KEY", "relevan_read_env");
    vi.stubEnv("RELEVAN_ORG", "acme");
    vi.stubEnv("RELEVAN_API_URL", "https://api.example.test");

    const client = relevan();

    expect(client).toMatchObject({
      orgSlug: "acme",
      apiBaseUrl: "https://api.example.test",
      integration: `next/${VERSION}`,
    });
    expect(relevan()).toBe(client);
  });

  it("names the missing variable", () => {
    vi.stubEnv("RELEVAN_API_KEY", "");
    vi.stubEnv("RELEVAN_ORG", "acme");

    expect(() => relevan()).toThrow("RELEVAN_API_KEY");
    expect(() => relevan({ apiKey: "relevan_read_x", orgSlug: "" })).toThrow("RELEVAN_ORG");
  });

  it("reads the default index", () => {
    vi.stubEnv("RELEVAN_INDEX", "docs");
    expect(defaultIndex()).toBe("docs");
    vi.stubEnv("RELEVAN_INDEX", "");
    expect(defaultIndex()).toBeUndefined();
  });
});
