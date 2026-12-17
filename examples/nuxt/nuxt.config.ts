// The key stays on the server. Set the environment of the server, such as in .env:
// NUXT_RELEVAN_API_KEY, NUXT_RELEVAN_ORG, and NUXT_RELEVAN_INDEX, or RELEVAN_API_KEY,
// RELEVAN_ORG, and RELEVAN_INDEX.
import { defineNuxtConfig } from "nuxt/config";

export default defineNuxtConfig({
  modules: ["@relevan-dev/nuxt"],
  compatibilityDate: "2026-12-01",
  telemetry: false,
});
