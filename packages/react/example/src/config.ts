/// <reference types="vite/client" />
import { createRelevanClient } from "../../src/client.js";

const env: Record<string, unknown> = import.meta.env;

function envVar(name: string): string {
  const value = env[name];
  return typeof value === "string" ? value : "";
}

/** The example reads the index from Vite env vars, so it can point at any API. */
export const location = {
  apiBaseUrl: envVar("VITE_RELEVAN_API") || "http://localhost:3001",
  orgSlug: envVar("VITE_RELEVAN_ORG"),
  indexName: envVar("VITE_RELEVAN_INDEX"),
};

export const publishableKey = envVar("VITE_RELEVAN_KEY");

export const missingConfig = [
  ["VITE_RELEVAN_ORG", location.orgSlug],
  ["VITE_RELEVAN_INDEX", location.indexName],
  ["VITE_RELEVAN_KEY", publishableKey],
].flatMap(([name, value]) => (value ? [] : [name]));

export const client = createRelevanClient({ ...location, publishableKey });
