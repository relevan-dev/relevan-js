// Proves the default wiring with real LangChain runs and no feedback code in
// the app beyond the handler: the Documents keep their queryId, the handler
// sends an llm_judgment for each result that the answer cites, the model of an
// agent judges the search with the feedback tool, and one reportConversion
// line ties the outcome to the search.

import type { DocumentInterface } from "@langchain/core/documents";

import { AIMessage } from "@langchain/core/messages";
import { StringOutputParser } from "@langchain/core/output_parsers";
import { ChatPromptTemplate } from "@langchain/core/prompts";
import { RunnablePassthrough, RunnableSequence } from "@langchain/core/runnables";
import { createAgent } from "langchain";
import { describe, expect, it } from "vitest";

import { createRelevanLangChain } from "./index.js";
import {
  ScriptedChatModel,
  TRACE_QUERY_ID,
  callTool,
  connection,
  fakeRelevanApi,
} from "./test-fixtures.js";
import { VERSION } from "./version.js";

const ANSWER =
  "Rotate the key at https://docs.example.test/keys/rotate. Billing has its own page [doc-3].";

function context(documents: DocumentInterface[]): string {
  return documents
    .map((document) => `[${String(document.metadata["id"])}] ${document.pageContent}`)
    .join("\n");
}

function ragChain(relevan: ReturnType<typeof createRelevanLangChain>, answer: string) {
  return RunnableSequence.from([
    {
      context: relevan.retriever({ sessionId: "chat-7" }).pipe(context),
      question: new RunnablePassthrough(),
    },
    ChatPromptTemplate.fromTemplate(
      "Answer from the context. Cite each source by its url or [id].\n{context}\n\nQuestion: {question}",
    ),
    new ScriptedChatModel(new AIMessage(answer)),
    new StringOutputParser(),
  ]);
}

describe("feedback by default", () => {
  it("judges the documents that a RAG chain cites, and reports a one-line conversion", async () => {
    const api = fakeRelevanApi(undefined, { queryIds: [TRACE_QUERY_ID] });
    const relevan = createRelevanLangChain(connection(api));

    const answer = await relevan
      .withFeedback(ragChain(relevan, ANSWER))
      .invoke("How do I rotate my API key?");
    const converted = await relevan.reportConversion({
      label: "key_rotated",
      objectId: "doc-1",
      sessionId: "chat-7",
    });

    expect(answer).toBe(ANSWER);
    expect(converted).toBe(true);
    expect(api.searches()).toEqual([
      { query: "How do I rotate my API key?", size: 4, sessionId: "chat-7" },
    ]);
    expect(api.feedback()).toEqual([
      {
        actionName: "llm_judgment",
        queryId: TRACE_QUERY_ID,
        objectId: "doc-1",
        position: 0,
        grade: 2,
        sessionId: "chat-7",
      },
      {
        actionName: "llm_judgment",
        queryId: TRACE_QUERY_ID,
        objectId: "doc-3",
        position: 2,
        grade: 2,
        sessionId: "chat-7",
      },
      {
        actionName: "conversion",
        label: "key_rotated",
        objectId: "doc-1",
        queryId: TRACE_QUERY_ID,
        position: 0,
        sessionId: "chat-7",
      },
    ]);
    for (const call of api.calls) {
      expect(call.headers["x-relevan-integration"]).toBe(`langchain-js/${VERSION}`);
      expect(call.headers["x-api-key"]).toBe("relevan_read_secret");
    }
  });

  it("sends nothing when the answer cites no document", async () => {
    const api = fakeRelevanApi();
    const relevan = createRelevanLangChain(connection(api));

    await relevan
      .withFeedback(ragChain(relevan, "Rotate it in the console."))
      .invoke("How do I rotate my API key?");

    expect(api.searches()).toHaveLength(1);
    expect(api.feedback()).toEqual([]);
  });

  it("reports the judgment of an agent, its cited results, and a click of the reader", async () => {
    const api = fakeRelevanApi();
    const relevan = createRelevanLangChain(connection(api));
    const agent = createAgent({
      model: new ScriptedChatModel(
        callTool("relevan_search", { query: "rotate api key" }),
        callTool("relevan_feedback", {
          queryId: "q-1",
          grade: 2,
          results: [
            { id: "doc-1", grade: 2 },
            { id: "doc-9", grade: 0 },
          ],
        }),
        new AIMessage(ANSWER),
      ),
      tools: relevan.tools({ customerId: "user-9" }),
    });

    const state = await agent.invoke(
      { messages: [{ role: "user", content: "How do I rotate my API key?" }] },
      { configurable: { thread_id: "thread-42" }, callbacks: [relevan.handler] },
    );
    const clicked = await relevan.reportClick({ objectId: "doc-3", documents: state.messages });

    expect(clicked).toBe(true);
    expect(api.searches()).toEqual([
      { query: "rotate api key", size: 4, sessionId: "thread-42", customerId: "user-9" },
    ]);
    expect(api.feedback()).toEqual([
      {
        actionName: "search_judgment",
        queryId: "q-1",
        grade: 2,
        results: [{ objectId: "doc-1", grade: 2, position: 0 }],
        sessionId: "thread-42",
        customerId: "user-9",
      },
      {
        actionName: "llm_judgment",
        queryId: "q-1",
        objectId: "doc-1",
        position: 0,
        grade: 2,
        sessionId: "thread-42",
      },
      {
        actionName: "llm_judgment",
        queryId: "q-1",
        objectId: "doc-3",
        position: 2,
        grade: 2,
        sessionId: "thread-42",
      },
      { actionName: "click", queryId: "q-1", objectId: "doc-3", position: 2 },
    ]);
  });
});
