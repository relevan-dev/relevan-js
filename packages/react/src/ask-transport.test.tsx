// The Relevan transport with the AI SDK `DefaultChatTransport` (what `useChat`
// uses) and with the `transport` of the InstantSearch `Chat` widget, against
// a fake answer route, in Chromium.

import { SESSION_STORAGE_KEY } from "@relevan-dev/client";
import { DefaultChatTransport, type UIMessage, readUIMessageStream } from "ai";
import { Chat, ChatTrigger, InstantSearch } from "react-instantsearch";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render } from "vitest-browser-react";
import { userEvent } from "vitest/browser";

import { relevanAskTransport } from "./client.js";
import {
  answerParts,
  askStreamResponse,
  jsonResponse,
  requestJson,
  requestUrl,
} from "./test-fixtures.js";
import { VERSION } from "./version.js";

const location = {
  apiBaseUrl: "https://api.example.test",
  orgSlug: "acme",
  indexName: "docs",
  publishableKey: "relevan_pub_test",
};

const ASK_URL = "https://api.example.test/v1/public/acme/indexes/docs/ask";

const citation = {
  ref: 1,
  objectId: "doc-agent",
  queryId: "q-ask-1",
  position: 0,
  url: "https://docs.acme.test/agent",
  title: "Install the agent",
};

function fakeAskRoute() {
  return vi.fn<typeof fetch>(async (input) =>
    requestUrl(input) === ASK_URL
      ? askStreamResponse(
          answerParts("Install the gem [1]\\: it adds the agent.", [citation], {
            sessionId: "s-answer",
          }),
        )
      : jsonResponse({}, { status: 404 }),
  );
}

/** An InstantSearch search client that answers each search with no hits. The Chat widget does not search. */
const searchClient = {
  search: async (requests: readonly unknown[]) =>
    Promise.resolve({
      results: requests.map(() => ({
        hits: [],
        nbHits: 0,
        page: 0,
        nbPages: 0,
        hitsPerPage: 20,
        processingTimeMS: 0,
        exhaustiveNbHits: true,
        query: "",
        params: "",
      })),
    }),
};

describe(relevanAskTransport, () => {
  beforeEach(() => {
    sessionStorage.clear();
  });

  it("streams an answer through the AI SDK DefaultChatTransport", async () => {
    sessionStorage.setItem(SESSION_STORAGE_KEY, "s-search");
    const fetchMock = fakeAskRoute();
    const transport = new DefaultChatTransport<UIMessage>(
      relevanAskTransport({ ...location, fetch: fetchMock }),
    );
    const question: UIMessage = {
      id: "m-1",
      role: "user",
      parts: [{ type: "text", text: "How?" }],
    };

    const stream = await transport.sendMessages({
      trigger: "submit-message",
      chatId: "c-1",
      messageId: undefined,
      messages: [question],
      abortSignal: undefined,
    });
    let last: UIMessage | undefined;
    for await (const message of readUIMessageStream({ stream })) {
      last = message;
    }

    expect(last?.parts).toContainEqual(
      expect.objectContaining({ type: "text", text: "Install the gem [1]\\: it adds the agent." }),
    );
    expect(last?.parts).toContainEqual(
      expect.objectContaining({ type: "source-url", url: "https://docs.acme.test/agent" }),
    );
    expect(last?.parts).toContainEqual(
      expect.objectContaining({ type: "data-relevan-citations", data: [citation] }),
    );
    expect(last?.metadata).toMatchObject({ turnId: "t-1", outcome: "answered" });
    expect(requestJson(fetchMock.mock.calls[0]?.[1])).toMatchObject({
      id: "c-1",
      messages: [question],
      sessionId: "s-search",
    });
    expect(fetchMock.mock.calls[0]?.[1]?.headers).toMatchObject({
      "x-api-key": "relevan_pub_test",
      "x-relevan-integration": `react/${VERSION}`,
    });
    await vi.waitFor(() => {
      expect(sessionStorage.getItem(SESSION_STORAGE_KEY)).toBe("s-answer");
    });
  });

  it("drives the InstantSearch Chat widget with the Relevan route", async () => {
    const fetchMock = fakeAskRoute();
    const screen = await render(
      <InstantSearch indexName="docs" searchClient={searchClient}>
        <ChatTrigger />
        <Chat transport={relevanAskTransport({ ...location, fetch: fetchMock })} />
      </InstantSearch>,
    );

    screen.container.querySelector<HTMLButtonElement>(".ais-ChatToggleButton")?.click();
    const prompt = screen.getByRole("textbox").first();
    await userEvent.fill(prompt, "How do I install the agent?");
    await userEvent.keyboard("{Enter}");

    await expect.element(screen.getByText("Install the gem [1]: it adds the agent.")).toBeVisible();
    expect(requestUrl(fetchMock.mock.calls[0]?.[0] ?? "")).toBe(ASK_URL);
    expect(requestJson(fetchMock.mock.calls[0]?.[1])).toMatchObject({
      messages: [{ role: "user", parts: [{ type: "text", text: "How do I install the agent?" }] }],
    });
    expect(fetchMock.mock.calls[0]?.[1]?.headers).toMatchObject({
      "x-api-key": "relevan_pub_test",
    });
  });
});
