import { afterEach, describe, expect, it, vi } from "vitest";

import { createRelevanLangChain } from "./index.js";
import { TRACE_QUERY_ID, connection, fakeRelevanApi, first } from "./test-fixtures.js";

describe("the reports of the app", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("reports the click of a person on a Document, with its queryId exactly as returned", async () => {
    const api = fakeRelevanApi(undefined, { queryIds: [TRACE_QUERY_ID] });
    const relevan = createRelevanLangChain(connection(api));
    const second = first((await relevan.retriever().invoke("q")).slice(1));

    await expect(relevan.reportClick({ document: second })).resolves.toBe(true);

    expect(api.feedback()).toEqual([
      {
        actionName: "click",
        queryId: TRACE_QUERY_ID,
        objectId: "doc-2",
        position: 1,
        sessionId: "s-api",
      },
    ]);
  });

  it("finds the search of a conversion in the session of the retriever", async () => {
    const api = fakeRelevanApi();
    const relevan = createRelevanLangChain({ ...connection(api), source: "eval" });
    await relevan.retriever({ sessionId: "chat-1" }).invoke("q");

    await expect(
      relevan.reportConversion({ label: "signup", objectId: "doc-3", sessionId: "chat-1" }),
    ).resolves.toBe(true);
    await expect(relevan.reportConversion({ label: "signup", customerId: "user-1" })).resolves.toBe(
      true,
    );

    expect(api.feedback()).toEqual([
      {
        actionName: "conversion",
        label: "signup",
        objectId: "doc-3",
        queryId: "q-1",
        position: 2,
        sessionId: "chat-1",
        source: "eval",
      },
      { actionName: "conversion", label: "signup", customerId: "user-1", source: "eval" },
    ]);
  });

  it("returns false and warns, and never throws, when a report cannot be sent", async () => {
    const warn = vi.spyOn(console, "warn").mockReturnValue(undefined);
    const api = fakeRelevanApi(undefined, { feedbackStatus: 500 });
    const relevan = createRelevanLangChain(connection(api));
    const document = first(await relevan.retriever().invoke("q"));

    await expect(relevan.reportClick({ objectId: "doc-1" })).resolves.toBe(false);
    await expect(relevan.reportConversion({ label: "signup" })).resolves.toBe(false);
    await expect(relevan.reportClick({ document })).resolves.toBe(false);

    expect(api.feedback()).toHaveLength(1);
    expect(warn).toHaveBeenCalledTimes(3);
  });

  it("reports a judgment of a whole search, with the grades of its results", async () => {
    const api = fakeRelevanApi();
    const relevan = createRelevanLangChain(connection(api));
    const documents = await relevan.retriever().invoke("q");

    await expect(
      relevan.reportSearchJudgment({
        documents,
        grade: 1,
        grades: { "doc-2": 2, "doc-3": 0 },
        description: "Half of the results were about billing.",
      }),
    ).resolves.toBe(true);

    expect(api.feedback()).toEqual([
      {
        actionName: "search_judgment",
        queryId: "q-1",
        grade: 1,
        results: [
          { objectId: "doc-2", grade: 2, position: 1 },
          { objectId: "doc-3", grade: 0, position: 2 },
        ],
        description: "Half of the results were about billing.",
        sessionId: "s-api",
      },
    ]);
  });
});
