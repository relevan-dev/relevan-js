import { describe, expect, it } from "vitest";

import {
  type Attribution,
  attributionSetCookie,
  parseAttributions,
  readCookie,
} from "./server-cookies.js";

const NOW = 1_800_000_000;

function click(objectId: string, at = NOW): Attribution {
  return { index: "shop", objectId, queryId: `q-${objectId}`, position: 0, at };
}

function cookieValue(setCookie: string): string | undefined {
  return readCookie(setCookie.split(";")[0], "relevan_attr");
}

describe("the attribution cookie", () => {
  it("keeps the newest click of each object first, at most 10", () => {
    let entries: Attribution[] = [];
    for (let index = 0; index < 12; index += 1) {
      entries = parseAttributions(
        cookieValue(attributionSetCookie(entries, click(`sku-${String(index)}`), true)),
        NOW,
      );
    }
    entries = parseAttributions(
      cookieValue(attributionSetCookie(entries, click("sku-5"), true)),
      NOW,
    );

    expect(entries).toHaveLength(10);
    expect(entries[0]?.objectId).toBe("sku-5");
    expect(entries.filter((entry) => entry.objectId === "sku-5")).toHaveLength(1);
  });

  it("stays under 2 KB with long ids", () => {
    const long = (id: string) => ({ ...click(id.padEnd(200, "x")), queryId: "q".repeat(200) });
    let entries: Attribution[] = [];
    let setCookie = "";
    for (let index = 0; index < 10; index += 1) {
      setCookie = attributionSetCookie(entries, long(String(index)), false);
      entries = parseAttributions(cookieValue(setCookie), NOW);
    }

    expect(setCookie.length).toBeLessThan(2200);
    expect(entries.length).toBeGreaterThan(0);
  });

  it("drops clicks older than 24 hours and ignores a bad value", () => {
    const value = JSON.stringify([click("old", NOW - 25 * 60 * 60), click("new"), { objectId: 3 }]);

    expect(parseAttributions(value, NOW).map((entry) => entry.objectId)).toEqual(["new"]);
    expect(parseAttributions("not json", NOW)).toEqual([]);
  });
});
