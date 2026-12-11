import { createRelevanCollector as clientCollector } from "@relevan-dev/client/collector";
import { describe, expect, it } from "vitest";

import packageJson from "../package.json" with { type: "json" };
import { createRelevanCollector } from "./collector.js";

describe("the collector entry", () => {
  it("is the subpath export @relevan-dev/react/collector", () => {
    expect(packageJson.exports["./collector"]).toEqual({
      types: "./dist/collector.d.ts",
      default: "./dist/collector.js",
    });
  });

  it("is the collector of @relevan-dev/client", () => {
    expect(createRelevanCollector).toBe(clientCollector);
  });
});
