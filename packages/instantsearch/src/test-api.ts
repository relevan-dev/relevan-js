import { FEEDBACK_API_VERSION } from "@relevan-dev/client/server";
import { vi } from "vitest";

import {
  PRODUCTS,
  PRODUCT_VALUES,
  jsonResponse,
  requestJson,
  requestUrl,
  searchResponse,
} from "./test-fixtures.js";

export const API_BASE_URL = "https://api.example.test";
export const SEARCH_URL = `${API_BASE_URL}/v1/acme/indexes/products/search`;
export const FILTER_VALUES_URL = `${API_BASE_URL}/v1/acme/indexes/products/filter-values`;
export const FEEDBACK_URL = `${API_BASE_URL}/${FEEDBACK_API_VERSION}/acme/indexes/products/feedback`;

function sessionOf(body: unknown): string {
  return typeof body === "object" &&
    body !== null &&
    "sessionId" in body &&
    typeof body.sessionId === "string"
    ? body.sessionId
    : "session-new";
}

/** A fake of the private Relevan routes of the org `acme` and its index `products`. */
export function fakeRelevanApi() {
  return vi.fn<typeof fetch>(async (input, init) =>
    Promise.resolve(respond(requestUrl(input), init)),
  );
}

function respond(url: string, init: RequestInit | undefined): Response {
  if (url === SEARCH_URL) {
    return jsonResponse(
      searchResponse(PRODUCTS, { queryId: "q-1", sessionId: sessionOf(requestJson(init)) }),
    );
  }
  if (url === FILTER_VALUES_URL) {
    return jsonResponse(PRODUCT_VALUES);
  }
  if (url === FEEDBACK_URL) {
    return jsonResponse({ message: "Feedback recorded" });
  }
  return jsonResponse({ message: "Not found" }, { status: 404 });
}

/** The bodies of the feedback calls to Relevan. */
export function feedbackBodies(api: ReturnType<typeof fakeRelevanApi>): unknown[] {
  return api.mock.calls
    .filter(([input]) => requestUrl(input) === FEEDBACK_URL)
    .map(([, init]) => requestJson(init));
}
