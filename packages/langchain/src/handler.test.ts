import { AIMessage } from "@langchain/core/messages";
import { StringOutputParser } from "@langchain/core/output_parsers";
import { RunnableLambda, RunnableSequence } from "@langchain/core/runnables";
import { createAgent } from "langchain";
import { describe, expect, it } from "vitest";

import { createRelevanLangChain } from "./index.js";
import { ScriptedChatModel, callTool, connection, fakeRelevanApi } from "./test-fixtures.js";

function chainAnswering(relevan: ReturnType<typeof createRelevanLangChain>, answer: string) {
  return RunnableSequence.from([
    relevan.retriever(),
    RunnableLambda.from(() => "Answer the question."),
    new ScriptedChatModel(new AIMessage(answer)),
    new StringOutputParser(),
  ]);
}

function judged(api: ReturnType<typeof fakeRelevanApi>) {
  return api
    .feedback()
    .filter(
      (body): body is { actionName: string; queryId: string; objectId: string } =>
        typeof body === "object" && body !== null && "objectId" in body,
    )
    .map((body) => `${body.queryId}:${body.objectId}`)
    .toSorted();
}

describe("RelevanFeedbackHandler", () => {
  it("keeps the runs that share one handler apart", async () => {
    const api = fakeRelevanApi(undefined, { queryIds: ["q-a", "q-b"] });
    const relevan = createRelevanLangChain(connection(api));

    await Promise.all([
      relevan.withFeedback(chainAnswering(relevan, "See [doc-1].")).invoke("first"),
      relevan.withFeedback(chainAnswering(relevan, "See [doc-2].")).invoke("second"),
    ]);

    expect(api.searches()).toHaveLength(2);
    const pairs = judged(api);
    expect(pairs).toHaveLength(2);
    expect(new Set(pairs.map((pair) => pair.split(":")[1]))).toEqual(new Set(["doc-1", "doc-2"]));
    expect(new Set(pairs.map((pair) => pair.split(":")[0]))).toEqual(new Set(["q-a", "q-b"]));
  });

  it("judges the cited results of a streamed run when the stream ends", async () => {
    const api = fakeRelevanApi();
    const relevan = createRelevanLangChain(connection(api));

    const stream = await relevan.withFeedback(chainAnswering(relevan, "See [doc-2].")).stream("q");
    for await (const chunk of stream) {
      expect(chunk).toBeTypeOf("string");
    }

    expect(judged(api)).toEqual(["q-1:doc-2"]);
  });

  it("sends nothing for a run that fails", async () => {
    const api = fakeRelevanApi();
    const relevan = createRelevanLangChain(connection(api));
    const failing = RunnableSequence.from([
      chainAnswering(relevan, "See [doc-1]."),
      RunnableLambda.from(() => {
        throw new Error("the app failed");
      }),
    ]);

    await expect(relevan.withFeedback(failing).invoke("q")).rejects.toThrow("the app failed");

    expect(api.feedback()).toEqual([]);
  });

  it("sends nothing for a retriever run on its own", async () => {
    const api = fakeRelevanApi();
    const relevan = createRelevanLangChain(connection(api));

    const documents = await relevan.retriever().invoke("q", { callbacks: [relevan.handler] });

    expect(documents).toHaveLength(3);
    expect(api.feedback()).toEqual([]);
  });

  it("reads citations only from the text of the model, not from tool results", async () => {
    const api = fakeRelevanApi();
    const relevan = createRelevanLangChain(connection(api));
    const agent = createAgent({
      model: new ScriptedChatModel(
        callTool("relevan_search", { query: "limits" }),
        new AIMessage("I found nothing that answers this."),
      ),
      tools: relevan.tools(),
    });

    await relevan.withFeedback(agent).invoke({ messages: [{ role: "user", content: "limits?" }] });

    expect(api.searches()).toHaveLength(1);
    expect(api.feedback()).toEqual([]);
  });

  it("judges a cited result of an agent that withFeedback wraps", async () => {
    const api = fakeRelevanApi();
    const relevan = createRelevanLangChain(connection(api));
    const agent = createAgent({
      model: new ScriptedChatModel(
        callTool("relevan_search", { query: "limits" }),
        new AIMessage("The limits are at https://docs.example.test/limits."),
      ),
      tools: relevan.tools({ sessionId: "chat-1" }),
    });

    await relevan.withFeedback(agent).invoke({ messages: [{ role: "user", content: "limits?" }] });

    expect(api.feedback()).toEqual([
      {
        actionName: "llm_judgment",
        queryId: "q-1",
        objectId: "doc-2",
        position: 1,
        grade: 2,
        sessionId: "chat-1",
      },
    ]);
  });

  it("keeps judging when the app passes more callbacks at invoke time", async () => {
    const api = fakeRelevanApi();
    const relevan = createRelevanLangChain(connection(api));
    const seen: string[] = [];
    const agent = createAgent({
      model: new ScriptedChatModel(
        callTool("relevan_search", { query: "keys" }),
        new AIMessage("Use [doc-1]."),
      ),
      tools: relevan.tools(),
    });

    await relevan.withFeedback(agent).invoke(
      { messages: [{ role: "user", content: "keys?" }] },
      {
        callbacks: [
          {
            handleChainEnd: () => {
              seen.push("end");
            },
          },
        ],
      },
    );

    expect(seen.length).toBeGreaterThan(0);
    expect(judged(api)).toEqual(["q-1:doc-1"]);
  });

  it("reads the text of content blocks, which some chat models send with an empty text", async () => {
    const api = fakeRelevanApi();
    const relevan = createRelevanLangChain(connection(api));
    const agent = createAgent({
      model: new ScriptedChatModel(
        callTool("relevan_search", { query: "keys" }),
        new AIMessage({
          content: [{ type: "text", text: "See https://docs.example.test/limits" }],
        }),
      ),
      tools: relevan.tools(),
    });

    await relevan.withFeedback(agent).invoke({ messages: [{ role: "user", content: "limits?" }] });

    expect(judged(api)).toEqual(["q-1:doc-2"]);
  });
});
