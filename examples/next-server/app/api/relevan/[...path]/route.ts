import { relevanRoute } from "@relevan-dev/next/server";

// Serves POST /api/relevan/search, /click, and /conversion with RELEVAN_API_KEY,
// RELEVAN_ORG, and RELEVAN_INDEX from the environment.
export const { POST } = relevanRoute();
