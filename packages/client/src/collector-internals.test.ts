import { describe, expectTypeOf, it } from "vitest";

import type { UbiEvent } from "./collector-internals.js";

describe("a UBI event", () => {
  it("takes only the actions that the events route accepts", () => {
    expectTypeOf<UbiEvent["action_name"]>().toEqualTypeOf<
      "click" | "view" | "impression" | "add_to_cart" | "purchase"
    >();
  });
});
