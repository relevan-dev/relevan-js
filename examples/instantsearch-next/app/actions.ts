"use server";

import { headers } from "next/headers";

import { relevan } from "../lib/relevan";

/** A checkout. The conversion is one line: the handler finds the clicked search in the cookies. */
export async function buy(objectId: string): Promise<void> {
  await relevan.reportConversion(await headers(), { objectId, label: "purchase" });
}
