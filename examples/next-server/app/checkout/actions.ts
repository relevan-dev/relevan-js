"use server";

import { reportConversion } from "@relevan-dev/next/server";

// A checkout server action. One line reports the conversion: the session and
// the search of the last click on the product come from the Relevan cookies.
export async function placeOrder(formData: FormData): Promise<void> {
  const objectId = formData.get("objectId");
  if (typeof objectId !== "string") {
    return;
  }
  // ...create the order here...
  await reportConversion({ objectId, label: "purchase" });
}
