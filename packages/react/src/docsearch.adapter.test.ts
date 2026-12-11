import { describe, expect, it, vi } from "vitest";

import type { RelevanClient } from "./client.js";
import type { SearchRequest } from "./types.js";

import { mapHitToDocSearch } from "./docsearch-hit.js";
import { relevanDocSearchProps } from "./docsearch.js";
import { searchHit, searchResponse } from "./test-fixtures.js";

function fakeClient() {
  const search = vi.fn<RelevanClient["search"]>(async (request: SearchRequest) =>
    searchResponse(
      [
        searchHit("doc-1", { title: "One", url: "/one" }),
        searchHit("doc-2", { title: "No URL" }),
        searchHit("doc-3", { title: "Three", url: "/three" }),
      ],
      { queryId: `q-${request.query}` },
    ),
  );
  const trackClick = vi.fn<RelevanClient["trackClick"]>(async () => undefined);
  const client: RelevanClient = {
    location: { apiBaseUrl: "https://api.example.test", orgSlug: "acme", indexName: "docs" },
    search,
    trackClick,
  };
  return { client, search, trackClick };
}

const algoliaClient = {
  search: async (_params: unknown): Promise<{ results: unknown[] }> => ({ results: [] }),
  addAlgoliaAgent: () => undefined,
  transporter: { algoliaAgent: { value: "", add: () => undefined } },
};

function transformedSearch(props: ReturnType<typeof relevanDocSearchProps>) {
  return props.transformSearchClient(algoliaClient).search;
}

describe(relevanDocSearchProps, () => {
  it("answers a DocSearch multi-search from Relevan", async () => {
    const { client, search } = fakeClient();
    const props = relevanDocSearchProps({
      client,
      debounceMs: 0,
      request: { mode: "autocomplete", filters: [{ field: "lang", value: "en" }] },
    });

    const response = await transformedSearch(props)({
      requests: [{ indexName: "relevan", query: "one", hitsPerPage: 5 }],
    });

    expect(search).toHaveBeenCalledWith({
      query: "one",
      size: 5,
      mode: "autocomplete",
      filters: [{ field: "lang", value: "en" }],
    });
    expect(response).toMatchObject({
      results: [
        {
          index: "relevan",
          nbHits: 3,
          queryID: "q-one",
          hits: [{ objectID: "doc-1" }, { objectID: "doc-3" }],
        },
      ],
    });
  });

  it("reads the legacy array form of a search", async () => {
    const { client, search } = fakeClient();
    const props = relevanDocSearchProps({ client, debounceMs: 0 });

    await transformedSearch(props)([
      { indexName: "relevan", params: { query: "legacy", hitsPerPage: 7 } },
    ]);

    expect(search).toHaveBeenCalledWith({ query: "legacy", size: 7 });
  });

  it("sends only the newest of the searches that arrive within the debounce, and answers each with it", async () => {
    const { client, search } = fakeClient();
    const props = relevanDocSearchProps({ client, debounceMs: 20 });
    const searchFn = transformedSearch(props);

    const [first, second] = await Promise.all([
      searchFn({ requests: [{ indexName: "relevan", query: "r" }] }),
      searchFn({ requests: [{ indexName: "relevan", query: "ra" }] }),
    ]);

    expect(search).toHaveBeenCalledTimes(1);
    expect(search).toHaveBeenCalledWith({ query: "ra", size: 20 });
    // An empty answer for the replaced search would show "No results" until the newest answers.
    expect(first).toMatchObject({ results: [{ queryID: "q-ra" }] });
    expect(second).toMatchObject({ results: [{ queryID: "q-ra" }] });
  });

  it("answers a facet request with no facet values", async () => {
    const { client, search } = fakeClient();
    const props = relevanDocSearchProps({ client, debounceMs: 0 });

    const response = await transformedSearch(props)({
      requests: [{ indexName: "relevan", type: "facet", facet: "lang", query: "x" }],
    });

    expect(search).not.toHaveBeenCalled();
    expect(response).toEqual({
      results: [{ facetHits: [], exhaustiveFacetsCount: true, processingTimeMS: 0 }],
    });
  });

  it("sends the position of the hit in the Relevan response, not in the DocSearch list", async () => {
    const { client, trackClick } = fakeClient();
    const navigate = vi.fn<(url: string) => void>();
    const props = relevanDocSearchProps({ client, debounceMs: 0, navigate });
    await transformedSearch(props)({ requests: [{ indexName: "relevan", query: "three" }] });
    const hit = mapHitToDocSearch(searchHit("doc-3", { title: "Three", url: "/three" }));

    if (hit) {
      props.navigator.navigate({ itemUrl: hit.url, item: hit });
    }

    expect(navigate).toHaveBeenCalledWith("/three");
    expect(trackClick).toHaveBeenCalledWith({ queryId: "q-three", objectId: "doc-3", position: 2 });
  });

  it("sends no click for a stored recent search", async () => {
    const { client, trackClick } = fakeClient();
    const props = relevanDocSearchProps({ client, debounceMs: 0, navigate: vi.fn() });
    await transformedSearch(props)({ requests: [{ indexName: "relevan", query: "one" }] });

    props.navigator.navigate({ itemUrl: "/one", item: { objectID: "doc-1", url: "/one" } });

    expect(trackClick).not.toHaveBeenCalled();
  });
});
