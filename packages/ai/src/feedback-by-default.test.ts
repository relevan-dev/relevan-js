// Proves the default wiring with the real AI SDK and no feedback code in the
// app: the search tool keeps the queryId, `onEnd` sends an llm_judgment for
// each result that the answer cites, the model judges the search with the
// feedback tool, and one reportConversion line ties the outcome to the search.

import { generateText, isStepCount, streamText } from "ai";
import { describe, expect, it } from "vitest";

import { createRelevanAI } from "./index.js";
import { API, fakeRelevanApi, scriptedModel, text, toolCall } from "./test-fixtures.js";
import { VERSION } from "./version.js";

function relevanFor(api: ReturnType<typeof fakeRelevanApi>) {
  return createRelevanAI({
    apiBaseUrl: API,
    orgSlug: "acme",
    apiKey: "relevan_read_secret",
    index: "docs",
    fetch: api.fetch,
  });
}

const ANSWER =
  "Rotate the key at https://docs.example.test/keys/rotate. Billing has its own page [doc-3].";

describe("feedback by default", () => {
  it("reports the cited results, the judgment of the model, and a one-line conversion", async () => {
    const api = fakeRelevanApi();
    const relevan = relevanFor(api);
    const tools = relevan.tools({ sessionId: "chat-7", customerId: "user-9" });

    const result = await generateText({
      model: scriptedModel(
        [toolCall("relevanSearch", { query: "rotate api key" })],
        [
          toolCall("relevanFeedback", {
            queryId: "q-1",
            grade: 2,
            results: [{ id: "doc-1", grade: 2 }],
          }),
        ],
        [text(ANSWER)],
      ),
      prompt: "How do I rotate my API key?",
      tools,
      stopWhen: isStepCount(5),
      onEnd: relevan.onEnd,
    });
    const reported = await relevan.reportConversion({
      label: "key_rotated",
      objectId: "doc-1",
      sessionId: "chat-7",
      messages: result.responseMessages,
    });

    expect(reported).toBe(true);
    expect(api.searches()).toEqual([
      { query: "rotate api key", size: 5, sessionId: "chat-7", customerId: "user-9" },
    ]);
    expect(api.feedback()).toEqual([
      {
        actionName: "search_judgment",
        queryId: "q-1",
        grade: 2,
        results: [{ objectId: "doc-1", grade: 2, position: 0 }],
        sessionId: "chat-7",
        customerId: "user-9",
      },
      { actionName: "llm_judgment", queryId: "q-1", objectId: "doc-1", position: 0, grade: 2 },
      { actionName: "llm_judgment", queryId: "q-1", objectId: "doc-3", position: 2, grade: 2 },
      {
        actionName: "conversion",
        label: "key_rotated",
        objectId: "doc-1",
        queryId: "q-1",
        position: 0,
        sessionId: "chat-7",
      },
    ]);
    for (const call of api.calls) {
      expect(call.headers["x-relevan-integration"]).toBe(`ai/${VERSION}`);
      expect(call.headers["x-api-key"]).toBe("relevan_read_secret");
    }
  });

  it("works the same with streamText", async () => {
    const api = fakeRelevanApi();
    const relevan = relevanFor(api);

    const result = streamText({
      model: scriptedModel(
        [toolCall("relevanSearch", { query: "limits" })],
        [text("See https://docs.example.test/limits/.")],
      ),
      prompt: "What are the rate limits?",
      tools: relevan.tools(),
      stopWhen: isStepCount(5),
      onEnd: relevan.onEnd,
    });
    await result.consumeStream();
    await result.steps;

    await expect
      .poll(() => api.feedback())
      .toEqual([
        { actionName: "llm_judgment", queryId: "q-1", objectId: "doc-2", position: 1, grade: 2 },
      ]);
  });

  it("keeps the queryId with the results that the model gets", async () => {
    const api = fakeRelevanApi();
    const relevan = relevanFor(api);

    const result = await generateText({
      model: scriptedModel(
        [toolCall("relevanSearch", { query: "keys", size: 2 })],
        [text("No citation.")],
      ),
      prompt: "keys",
      tools: relevan.tools(),
      stopWhen: isStepCount(5),
      onEnd: relevan.onEnd,
    });

    const [searchResult] = result.steps[0]?.toolResults ?? [];
    expect(searchResult?.output).toMatchObject({
      index: "docs",
      queryId: "q-1",
      results: [
        {
          id: "doc-1",
          position: 0,
          url: "https://docs.example.test/keys/rotate",
          title: "Rotate an API key",
        },
        { id: "doc-2", position: 1 },
        { id: "doc-3", position: 2 },
      ],
    });
    expect(api.searches()).toEqual([{ query: "keys", size: 2 }]);
    expect(api.feedback()).toEqual([]);
  });
});
