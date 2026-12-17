import { describe, expect, it } from "vitest";

import { citedResults } from "./citations.js";

const search = {
  index: "docs",
  queryId: "q-1",
  totalHits: 3,
  results: [
    { id: "a", position: 0, url: "https://docs.example.test/a", document: {} },
    { id: "b", position: 1, url: "https://docs.example.test/a/b", document: {} },
    { id: "c", position: 2, document: {} },
  ],
};

/** An AI SDK end event with one search and the answer text. */
function aiSdkResult(answer: string, sources: unknown[] = []) {
  return {
    text: answer,
    steps: [
      {
        text: "",
        toolResults: [{ type: "tool-result", toolName: "relevanSearch", output: search }],
      },
      { text: answer, toolResults: [], sources },
    ],
  };
}

const ids = (answer: string, sources?: unknown[]) =>
  citedResults(aiSdkResult(answer, sources)).map((hit) => hit.id);

describe("the cited results of an answer", () => {
  it("finds a result by its URL, as a whole URL only", () => {
    expect(ids("See https://docs.example.test/a/b.")).toEqual(["b"]);
    expect(ids("See [the guide](https://docs.example.test/a).")).toEqual(["a"]);
    expect(ids("See https://docs.example.test/a/ and more")).toEqual(["a"]);
    expect(ids("See https://docs.example.test/a.html")).toEqual([]);
    expect(ids("See https://docs.example.test/abc")).toEqual([]);
  });

  it("finds a result by its id in brackets", () => {
    expect(ids("The billing page [c] says so.")).toEqual(["c"]);
    expect(ids("The letter c alone is not a citation.")).toEqual([]);
  });

  it("finds a result by a source part of the answer", () => {
    expect(
      ids("Done.", [{ type: "source", sourceType: "url", url: "https://docs.example.test/a/" }]),
    ).toEqual(["a"]);
  });

  it("keeps the queryId, the index, and the position of each cited result", () => {
    expect(citedResults(aiSdkResult("[a] and [c]"))).toEqual([
      expect.objectContaining({ id: "a", position: 0, index: "docs", queryId: "q-1" }),
      expect.objectContaining({ id: "c", position: 2, index: "docs", queryId: "q-1" }),
    ]);
  });

  it("counts a result that two searches returned once, for the last search", () => {
    const again = { ...search, queryId: "q-2", results: [{ ...search.results[2], position: 0 }] };
    const result = {
      text: "[c]",
      steps: [
        { toolResults: [{ output: search }] },
        { toolResults: [{ output: again }] },
        { text: "[c]", toolResults: [] },
      ],
    };
    expect(citedResults(result)).toEqual([
      expect.objectContaining({ id: "c", position: 0, queryId: "q-2" }),
    ]);
  });

  it("reads the Mastra shape of a tool result", () => {
    const mastra = {
      text: "Read [c].",
      steps: [
        {
          text: "",
          toolResults: [
            { type: "tool-result", payload: { toolName: "relevanSearch", result: search } },
          ],
        },
        { text: "Read [c].", toolResults: [] },
      ],
    };
    expect(citedResults(mastra).map((hit) => hit.id)).toEqual(["c"]);
  });

  it("ignores the output of other tools", () => {
    const result = {
      text: "[a]",
      steps: [
        {
          text: "[a]",
          toolResults: [{ output: { queryId: "q", results: "no" } }, { output: null }],
        },
      ],
    };
    expect(citedResults(result)).toEqual([]);
  });
});
