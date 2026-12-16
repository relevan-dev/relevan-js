import { placeOrder } from "./actions";

export default async function CheckoutPage({
  searchParams,
}: {
  searchParams: Promise<{ product?: string }>;
}) {
  const { product = "sku-1" } = await searchParams;
  return (
    <form action={placeOrder}>
      <input type="hidden" name="objectId" value={product} />
      <button type="submit">Buy {product}</button>
    </form>
  );
}
