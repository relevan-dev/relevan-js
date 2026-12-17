// A checkout: one line reports the conversion, tied to the last click on the product.
import { reportConversion } from "@relevan-dev/nuxt/server";
import { defineEventHandler, readBody } from "h3";

export default defineEventHandler(async (event) => {
  const body = await readBody<{ productId?: string }>(event);
  const productId = body.productId ?? "";
  // ...create the order...
  const reported = await reportConversion(event, { objectId: productId, label: "purchase" });
  return { ordered: productId, reported };
});
