// The node project has no DOM, as in a server render or a `next build`.

import { describe, expect, it } from "vitest";

describe("the package entry", () => {
  it("imports with no DOM", async () => {
    expect(globalThis).not.toHaveProperty("HTMLElement");
    expect(globalThis).not.toHaveProperty("customElements");
    expect(globalThis).not.toHaveProperty("window");

    const widget = await import("./index.js");

    expect(widget.ELEMENT_NAME).toBe("relevan-search");
    expect(widget.init).toBeTypeOf("function");
  });
});
