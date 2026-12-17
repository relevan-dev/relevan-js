// The app-side feedback: conversions and clicks find their search, and never throw.

import { afterEach, describe, expect, it, vi } from "vitest";

import { createRelevanAI } from "./index.js";
import { API, fakeRelevanApi } from "./test-fixtures.js";

function setup(feedbackStatus = 202) {
  const api = fakeRelevanApi(undefined, { feedbackStatus });
  const relevan = createRelevanAI({
    apiBaseUrl: API,
    orgSlug: "acme",
    apiKey: "relevan_write_secret",
    index: "docs",
    fetch: api.fetch,
  });
  return { api, relevan };
}

const searchOutput = {
  index: "docs",
  queryId: "q-ui",
  totalHits: 2,
  results: [
    { id: "doc-1", position: 0, document: {} },
    { id: "doc-2", position: 1, document: {} },
  ],
};

/** UI messages as `useChat` keeps them, with a search tool part. */
const uiMessages = [
  { id: "u1", role: "user", parts: [{ type: "text", text: "plans?" }] },
  {
    id: "a1",
    role: "assistant",
    parts: [
      {
        type: "tool-relevanSearch",
        toolCallId: "c1",
        state: "output-available",
        input: {},
        output: searchOutput,
      },
      { type: "text", text: "See [doc-2]." },
    ],
  },
];

describe("reportConversion", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("finds the search of the object in the UI messages", async () => {
    const { api, relevan } = setup();
    await expect(
      relevan.reportConversion({
        label: "signup",
        objectId: "doc-2",
        customerId: "user-1",
        messages: uiMessages,
      }),
    ).resolves.toBe(true);
    expect(api.feedback()).toEqual([
      {
        actionName: "conversion",
        label: "signup",
        objectId: "doc-2",
        queryId: "q-ui",
        position: 1,
        customerId: "user-1",
      },
    ]);
  });

  it("finds the search of the object from the session alone, after a search tool call", async () => {
    const { api, relevan } = setup();
    const { relevanSearch } = relevan.tools({ sessionId: "chat-3" });
    await relevanSearch.execute?.(
      { query: "plans" },
      { toolCallId: "c1", messages: [], context: {} },
    );

    await relevan.reportConversion({ label: "signup", objectId: "doc-3", sessionId: "chat-3" });
    await relevan.reportConversion({ label: "signup", objectId: "doc-3", sessionId: "chat-other" });

    expect(api.feedback()).toEqual([
      {
        actionName: "conversion",
        label: "signup",
        objectId: "doc-3",
        queryId: "q-1",
        position: 2,
        sessionId: "chat-3",
      },
      { actionName: "conversion", label: "signup", objectId: "doc-3", sessionId: "chat-other" },
    ]);
  });

  it("sends a conversion with no object for the session", async () => {
    const { api, relevan } = setup();
    await expect(relevan.reportConversion({ label: "signup", sessionId: "chat-1" })).resolves.toBe(
      true,
    );
    expect(api.feedback()).toEqual([
      { actionName: "conversion", label: "signup", sessionId: "chat-1" },
    ]);
  });

  it("resolves to false, and does not throw, when it cannot be tied or Relevan refuses it", async () => {
    const warn = vi.spyOn(console, "warn").mockReturnValue(undefined);
    const { api, relevan } = setup(400);
    await expect(relevan.reportConversion({ label: "signup" })).resolves.toBe(false);
    expect(api.calls).toEqual([]);
    await expect(relevan.reportConversion({ label: "signup", sessionId: "chat-1" })).resolves.toBe(
      false,
    );
    expect(warn).toHaveBeenCalledTimes(2);
  });
});

describe("reportClick", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("sends a production click with the queryId and the position from the messages", async () => {
    const { api, relevan } = setup();
    await expect(
      relevan.reportClick({ objectId: "doc-1", sessionId: "chat-1", messages: uiMessages }),
    ).resolves.toBe(true);
    expect(api.feedback()).toEqual([
      { actionName: "click", queryId: "q-ui", objectId: "doc-1", position: 0, sessionId: "chat-1" },
    ]);
  });

  it("resolves to false when no search returned the object", async () => {
    vi.spyOn(console, "warn").mockReturnValue(undefined);
    const { api, relevan } = setup();
    await expect(relevan.reportClick({ objectId: "doc-9", messages: uiMessages })).resolves.toBe(
      false,
    );
    expect(api.calls).toEqual([]);
  });
});

describe("onEnd", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("does not throw when Relevan refuses a judgment", async () => {
    const warn = vi.spyOn(console, "warn").mockReturnValue(undefined);
    const { api, relevan } = setup(500);
    await relevan.onEnd({
      text: "[doc-1]",
      steps: [{ text: "[doc-1]", toolResults: [{ output: searchOutput }] }],
    });
    expect(api.feedback()).toHaveLength(1);
    expect(warn).toHaveBeenCalledOnce();
  });
});
