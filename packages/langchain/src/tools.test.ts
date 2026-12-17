import { ToolMessage } from "@langchain/core/messages";
import { describe, expect, it } from "vitest";

import { createRelevanLangChain, isRelevanDocument } from "./index.js";
import { connection, fakeRelevanApi } from "./test-fixtures.js";

describe("the agent tools", () => {
  it("gives the model the results as JSON with the queryId, and the Documents as the artifact", async () => {
    const api = fakeRelevanApi();
    const [search] = createRelevanLangChain({ ...connection(api), k: 3 }).tools();

    const message: unknown = await search.invoke({
      id: "call-1",
      name: "relevan_search",
      args: { query: "keys", k: 50 },
      type: "tool_call",
    });

    if (!(message instanceof ToolMessage) || typeof message.content !== "string") {
      throw new TypeError("the search tool did not answer with a ToolMessage of text");
    }
    expect(JSON.parse(message.content)).toEqual({
      index: "docs",
      queryId: "q-1",
      totalHits: 3,
      results: [
        {
          id: "doc-1",
          position: 0,
          url: "https://docs.example.test/keys/rotate",
          title: "Rotate an API key",
          content: "title: Rotate an API key\nurl: https://docs.example.test/keys/rotate",
        },
        {
          id: "doc-2",
          position: 1,
          url: "https://docs.example.test/limits",
          title: "Rate limits",
          content: "title: Rate limits\nurl: https://docs.example.test/limits",
        },
        {
          id: "doc-3",
          position: 2,
          title: "Billing",
          content: "title: Billing\nbody: Plans and invoices.",
        },
      ],
    });
    const artifact: unknown = message.artifact;
    expect(
      Array.isArray(artifact) && artifact.length === 3 && artifact.every(isRelevanDocument),
    ).toBe(true);
    expect(api.searches()).toEqual([{ query: "keys", size: 3 }]);
  });

  it("keeps the filters of the app, which the model cannot change", async () => {
    const api = fakeRelevanApi();
    const [search] = createRelevanLangChain(connection(api)).tools({
      filters: [{ field: "tenant", value: "t-1" }],
      partition: "t-1",
    });

    const input = { query: "keys", filters: [] };
    await search.invoke(input);

    expect(api.searches()).toEqual([
      { query: "keys", size: 4, filters: [{ field: "tenant", value: "t-1" }], partition: "t-1" },
    ]);
  });

  it("tells the model when a search was judged already", async () => {
    const api = fakeRelevanApi(undefined, { feedbackStatus: 409 });
    const [, feedback] = createRelevanLangChain(connection(api)).tools();

    const answer = await feedback.invoke({ queryId: "q-from-earlier", grade: 1 });

    expect(answer).toBe("This search was judged already. Judge each queryId once.");
    expect(api.feedback()).toEqual([
      { actionName: "search_judgment", queryId: "q-from-earlier", grade: 1 },
    ]);
  });

  it("asks the model to cite its sources", () => {
    const [search] = createRelevanLangChain({ index: "docs" }).tools();
    expect(search.description).toContain("[doc-12]");
  });
});
