import type { render } from "vitest-browser-react";

import { vi } from "vitest";
import { userEvent } from "vitest/browser";

import { askStreamResponse, jsonResponse, requestJson, requestUrl } from "./test-fixtures.js";

// The fake Relevan API and the steps of the \`<AskAi>\` component tests.

export const location = {
  apiBaseUrl: "https://api.example.test",
  orgSlug: "acme",
  indexName: "docs",
  publishableKey: "relevan_pub_test",
};

export const ROUTES = "https://api.example.test/v1/public/acme/indexes/docs";

export const agentPage = {
  ref: 1,
  objectId: "doc-agent",
  queryId: "q-ask-1",
  position: 0,
  url: "https://docs.acme.test/agent",
  title: "Install the agent",
};

export const configPage = {
  ref: 2,
  objectId: "doc-config",
  queryId: "q-ask-1",
  position: 3,
  url: "https://docs.acme.test/config",
  title: "Configuration",
};

/** A fake Relevan API: the answer route streams `parts`, and the feedback routes take each event. */
export function fakeApi(parts: unknown[]) {
  return vi.fn<typeof fetch>(async (input) =>
    Promise.resolve(
      requestUrl(input) === `${ROUTES}/ask`
        ? askStreamResponse(parts, "q-ask-1")
        : jsonResponse({ status: "accepted" }, { status: 202 }),
    ),
  );
}

export function callsTo(fetchMock: ReturnType<typeof fakeApi>, path: string) {
  return fetchMock.mock.calls.filter(([input]) => requestUrl(input) === `${ROUTES}/${path}`);
}

export async function ask(screen: Awaited<ReturnType<typeof render>>, question: string) {
  await userEvent.fill(screen.getByRole("textbox", { name: "Ask a question" }), question);
  await screen.getByRole("button", { name: "Ask" }).click();
}

/** The id and the messages of the JSON body of an answer request. */
export function askBody(init: RequestInit | undefined): { id: string; messages: unknown[] } {
  const body = requestJson(init);
  if (
    typeof body !== "object" ||
    body === null ||
    !("id" in body) ||
    typeof body.id !== "string" ||
    !("messages" in body) ||
    !Array.isArray(body.messages)
  ) {
    throw new Error("Not an answer request");
  }
  return { id: body.id, messages: body.messages };
}

/** Keeps a link from leaving the test page. */
export function stayOnPage(link: Element): void {
  link.addEventListener("click", (event) => {
    event.preventDefault();
  });
}
