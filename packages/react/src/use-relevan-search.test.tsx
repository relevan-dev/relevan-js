import type { RelevanClient } from "@relevan-dev/client";

import { act } from "react";
import { describe, expect, it, vi } from "vitest";
import { renderHook } from "vitest-browser-react";

import { createRelevanClient } from "./client.js";
import {
  jsonResponse,
  requestJson,
  requestQuery,
  requestUrl,
  searchHit,
  searchResponse,
} from "./test-fixtures.js";
import { useRelevanSearch } from "./use-relevan-search.js";

const location = {
  apiBaseUrl: "https://api.example.test",
  orgSlug: "acme",
  indexName: "docs",
  publishableKey: "relevan_pub_test",
};

describe(useRelevanSearch, () => {
  it("searches once for the last query of a burst of keystrokes", async () => {
    const fetchMock = vi.fn<typeof fetch>(async (_input, init) =>
      jsonResponse(
        searchResponse([searchHit("doc-1", { title: requestQuery(init) })], { queryId: "q-1" }),
      ),
    );
    const client = createRelevanClient({ ...location, fetch: fetchMock });
    const { result } = await renderHook(() => useRelevanSearch({ client, debounceMs: 50 }));

    act(() => {
      result.current.setQuery("r");
    });
    act(() => {
      result.current.setQuery("ra");
    });
    act(() => {
      result.current.setQuery("rate");
    });

    await expect.poll(() => result.current.queryId).toBe("q-1");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(requestQuery(fetchMock.mock.calls[0]?.[1])).toBe("rate");
    expect(result.current.results.map((hit) => hit.document["title"])).toEqual(["rate"]);
    expect(result.current.isLoading).toBe(false);
  });

  it("aborts the request of an older query and keeps the results of the newer one", async () => {
    const signals: AbortSignal[] = [];
    const oldResponse = Promise.withResolvers<undefined>();
    const fetchMock = vi.fn<typeof fetch>(async (_input, init) => {
      const query = requestQuery(init) ?? "";
      if (init?.signal) {
        signals.push(init.signal);
      }
      if (query === "old") {
        await oldResponse.promise;
      }
      return jsonResponse(searchResponse([searchHit(query, {})], { queryId: `q-${query}` }));
    });
    const relevan = createRelevanClient({ ...location, fetch: fetchMock });
    const searches: Promise<unknown>[] = [];
    const client: RelevanClient = {
      ...relevan,
      search: async (request, options) => {
        const response = relevan.search(request, options);
        searches.push(response);
        return response;
      },
    };
    const { result } = await renderHook(() => useRelevanSearch({ client, debounceMs: 0 }));

    act(() => {
      result.current.setQuery("old");
    });
    await expect.poll(() => fetchMock.mock.calls.length).toBe(1);
    act(() => {
      result.current.setQuery("new");
    });

    await expect.poll(() => result.current.queryId).toBe("q-new");
    expect(signals[0]?.aborted).toBe(true);
    await act(async () => {
      oldResponse.resolve(undefined);
      await Promise.allSettled(searches);
    });
    expect(result.current.queryId).toBe("q-new");
  });

  it("sends a click with the queryId of the shown results", async () => {
    const fetchMock = vi.fn<typeof fetch>(async (input) =>
      requestUrl(input).endsWith("/search")
        ? jsonResponse(
            searchResponse([searchHit("doc-1", {}), searchHit("doc-2", {})], { queryId: "q-7" }),
          )
        : jsonResponse({ message: "ok" }),
    );
    const client = createRelevanClient({ ...location, fetch: fetchMock });
    const { result } = await renderHook(() => useRelevanSearch({ client, debounceMs: 0 }));
    act(() => {
      result.current.setQuery("keys");
    });
    await expect.poll(() => result.current.results.length).toBe(2);

    const [, second] = result.current.results;
    if (second) {
      result.current.trackClick(second, 1);
    }

    await expect.poll(() => fetchMock.mock.calls.length).toBe(2);
    const [input, init] = fetchMock.mock.calls[1] ?? ["", undefined];
    expect(requestUrl(input)).toBe("https://api.example.test/v1/public/acme/indexes/docs/feedback");
    expect(requestJson(init)).toMatchObject({
      actionName: "click",
      queryId: "q-7",
      objectId: "doc-2",
      position: 1,
    });
  });

  it("clears the results of the old client when the client changes, and sends no click", async () => {
    const oldFetch = vi.fn<typeof fetch>(async () =>
      jsonResponse(searchResponse([searchHit("old-doc", {})], { queryId: "q-old" })),
    );
    const newResponse = Promise.withResolvers<undefined>();
    const newFetch = vi.fn<typeof fetch>(async (input) => {
      if (requestUrl(input).endsWith("/search")) {
        await newResponse.promise;
        return jsonResponse(searchResponse([searchHit("new-doc", {})], { queryId: "q-new" }));
      }
      return jsonResponse({ message: "ok" });
    });
    const oldClient = createRelevanClient({ ...location, fetch: oldFetch });
    const newClient = createRelevanClient({ ...location, indexName: "blog", fetch: newFetch });
    const { result, rerender } = await renderHook((props?: { client: RelevanClient }) =>
      useRelevanSearch({ client: props?.client ?? oldClient, debounceMs: 0 }),
    );
    act(() => {
      result.current.setQuery("keys");
    });
    await expect.poll(() => result.current.queryId).toBe("q-old");
    const [oldHit] = result.current.results;

    await rerender({ client: newClient });

    expect(result.current.results).toEqual([]);
    expect(result.current.queryId).toBeUndefined();
    expect(result.current.isLoading).toBe(true);
    if (oldHit) {
      result.current.trackClick(oldHit, 0);
    }
    newResponse.resolve(undefined);
    await expect.poll(() => result.current.queryId).toBe("q-new");
    expect(result.current.isLoading).toBe(false);
    expect(
      newFetch.mock.calls.filter(([input]) => requestUrl(input).endsWith("/feedback")),
    ).toEqual([]);
  });

  it("clears the results and sends nothing for an empty query", async () => {
    const fetchMock = vi.fn<typeof fetch>(async () =>
      jsonResponse(searchResponse([searchHit("doc-1", {})], { queryId: "q-1" })),
    );
    const client = createRelevanClient({ ...location, fetch: fetchMock });
    const { result } = await renderHook(() => useRelevanSearch({ client, debounceMs: 0 }));
    act(() => {
      result.current.setQuery("keys");
    });
    await expect.poll(() => result.current.results.length).toBe(1);

    act(() => {
      result.current.setQuery("   ");
    });

    await expect.poll(() => result.current.results.length).toBe(0);
    expect(result.current.queryId).toBeUndefined();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("reports an API error", async () => {
    const client = createRelevanClient({
      ...location,
      fetch: async () => jsonResponse({ message: "Origin not allowed" }, { status: 403 }),
    });
    const { result } = await renderHook(() => useRelevanSearch({ client, debounceMs: 0 }));

    act(() => {
      result.current.setQuery("keys");
    });

    await expect.poll(() => result.current.error?.message).toBe("Origin not allowed");
    expect(result.current.isLoading).toBe(false);
  });
});
