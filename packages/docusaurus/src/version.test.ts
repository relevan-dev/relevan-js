import { describe, expect, it } from "vitest";

import packageJson from "../package.json" with { type: "json" };
import { VERSION } from "./version.js";

describe("the package version", () => {
  it("equals the version in package.json", () => {
    expect(VERSION).toBe(packageJson.version);
  });
});
