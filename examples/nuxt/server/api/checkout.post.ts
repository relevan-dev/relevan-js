// A checkout: one line reports the conversion, tied to the last click on the product.
// oxlint-disable-next-line import/no-default-export -- Nitro loads a server route from its default export
export default defineEventHandler(async (event) => {
  const body = await readBody<{ productId?: string }>(event);
  const productId = body.productId ?? "";
  // ...create the order...
  const reported = await reportConversion(event, { objectId: productId, label: "purchase" });
  return { ordered: productId, reported };
});
