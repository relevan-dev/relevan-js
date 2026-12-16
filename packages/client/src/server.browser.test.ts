import { describe, expect, it } from "vitest";

import { BROWSER_IMPORT_MESSAGE } from "./server-guard.js";

// These tests run in Chromium, where a secret key would be public.
describe("@relevan-dev/client/server in a browser", () => {
  it("throws when the entry loads", async () => {
    await expect(import("./server.js")).rejects.toThrow(BROWSER_IMPORT_MESSAGE);
  });

  it("throws from the module of the browser export condition", async () => {
    await expect(import("./server-browser.js")).rejects.toThrow(BROWSER_IMPORT_MESSAGE);
  });

  it("refuses to create a client", async () => {
    const { createRelevanServerClient } = await import("./server-client.js");

    expect(() => createRelevanServerClient({ orgSlug: "acme", apiKey: "relevan_read_x" })).toThrow(
      BROWSER_IMPORT_MESSAGE,
    );
  });
});
