// Proves that the tools and the feedback work as they are in a Mastra agent:
// Mastra takes AI SDK tools, and `onEnd` reads the result of its onFinish.

import { Agent, type ToolsInput } from "@mastra/core/agent";
import { tool } from "ai";
import { describe, expect, it } from "vitest";
import { z } from "zod";

import { createRelevanAI } from "./index.js";
import { API, fakeRelevanApi, scriptedModel, text, toolCall } from "./test-fixtures.js";

describe("in a Mastra agent", () => {
  it("searches, reports the cited results and the judgment, and converts", async () => {
    const api = fakeRelevanApi();
    const relevan = createRelevanAI({
      apiBaseUrl: API,
      orgSlug: "acme",
      apiKey: "relevan_read_secret",
      index: "docs",
      fetch: api.fetch,
    });
    const placeOrder = relevan.withConversion(
      tool({
        description: "Order a plan.",
        inputSchema: z.object({ planId: z.string() }),
        execute: ({ planId }) => ({ ordered: planId }),
      }),
      { label: "purchase", sessionId: "chat-1", objectId: ({ planId }) => planId },
    );
    const agent = new Agent({
      id: "support",
      name: "Support",
      instructions: "Answer from the docs.",
      model: scriptedModel(
        [toolCall("relevanSearch", { query: "billing plans" })],
        [toolCall("relevanFeedback", { queryId: "q-1", grade: 1 })],
        [toolCall("placeOrder", { planId: "doc-3" })],
        [text("Ordered. The plans are on the billing page [doc-3].")],
      ),
      // Mastra 1.88 types its tools as AI SDK 4, 5, and 6 tools, and runs AI SDK 7 tools as they are.
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- no type guard can prove an AI SDK 7 tool is an AI SDK 6 tool; the run below proves Mastra runs it
      tools: { ...relevan.tools({ sessionId: "chat-1" }), placeOrder } as ToolsInput,
    });

    const result = await agent.generate("Which plan should I buy?", {
      maxSteps: 6,
      onFinish: relevan.onEnd,
    });

    expect(result.text).toContain("[doc-3]");
    await expect.poll(() => api.feedback()).toHaveLength(3);
    expect(api.searches()).toEqual([{ query: "billing plans", size: 5, sessionId: "chat-1" }]);
    expect(api.feedback()).toEqual([
      { actionName: "search_judgment", queryId: "q-1", grade: 1, sessionId: "chat-1" },
      {
        actionName: "conversion",
        label: "purchase",
        objectId: "doc-3",
        queryId: "q-1",
        position: 2,
        sessionId: "chat-1",
      },
      { actionName: "llm_judgment", queryId: "q-1", objectId: "doc-3", position: 2, grade: 2 },
    ]);
  });
});
