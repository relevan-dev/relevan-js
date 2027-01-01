import { act } from "react";
import { describe, expect, it, vi } from "vitest";
import { renderHook } from "vitest-browser-react";

import { createRelevanClient } from "./client.js";
import {
  jsonResponse,
  requestJson,
  requestQuery,
  searchHit,
  searchResponse,
  wait,
} from "./test-fixtures.js";
import { useRelevanSearch } from "./use-relevan-search.js";

const location = {
  apiBaseUrl: "https://api.example.test",
  orgSlug: "acme",
  indexName: "docs",
  publishableKey: "relevan_pub_test",
};

describe("the search modes of useRelevanSearch", () => {
  it("searches in mode autocomplete as the reader types", async () => {
    const fetchMock = vi.fn<typeof fetch>(async () =>
      jsonResponse(searchResponse([searchHit("doc-1", {})], { queryId: "q-1" })),
    );
    const client = createRelevanClient({ ...location, fetch: fetchMock });
    const { result } = await renderHook(() => useRelevanSearch({ client, debounceMs: 0 }));

    act(() => {
      result.current.setQuery("sea");
    });

    await expect.poll(() => result.current.queryId).toBe("q-1");
    expect(requestJson(fetchMock.mock.calls[0]?.[1])).toMatchObject({
      query: "sea",
      mode: "autocomplete",
    });
  });

  it("sends nothing for a query shorter than minQueryLength", async () => {
    const fetchMock = vi.fn<typeof fetch>(async (_input, init) =>
      jsonResponse(searchResponse([], { queryId: `q-${requestQuery(init) ?? ""}` })),
    );
    const client = createRelevanClient({ ...location, fetch: fetchMock });
    const { result, rerender } = await renderHook((props?: { minQueryLength: number }) =>
      useRelevanSearch({ client, debounceMs: 0, ...props }),
    );

    act(() => {
      result.current.setQuery(" s ");
    });
    await wait(50);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(result.current.isLoading).toBe(false);

    act(() => {
      result.current.setQuery("sea");
    });
    await expect.poll(() => result.current.queryId).toBe("q-sea");

    await rerender({ minQueryLength: 4 });
    expect(result.current.results).toEqual([]);
    expect(result.current.queryId).toBeUndefined();
    act(() => {
      result.current.setQuery("seas");
    });
    await expect.poll(() => result.current.queryId).toBe("q-seas");
    expect(fetchMock.mock.calls.map(([, init]) => requestQuery(init))).toEqual(["sea", "seas"]);
  });

  it("runs a full search in mode search on submit, with no debounce and no minimum length", async () => {
    const fetchMock = vi.fn<typeof fetch>(async (_input, init) => {
      const body = requestJson(init);
      const mode = typeof body === "object" && body !== null && "mode" in body ? body.mode : "";
      return jsonResponse(searchResponse([], { queryId: `q-${String(mode)}` }));
    });
    const client = createRelevanClient({ ...location, fetch: fetchMock });
    const { result } = await renderHook(() => useRelevanSearch({ client, debounceMs: 60_000 }));

    act(() => {
      result.current.setQuery("s");
    });
    act(() => {
      result.current.submit();
    });

    await expect.poll(() => result.current.queryId).toBe("q-search");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(requestJson(fetchMock.mock.calls[0]?.[1])).toMatchObject({ query: "s", mode: "search" });

    act(() => {
      result.current.submit("sea salt");
    });
    await expect.poll(() => fetchMock.mock.calls.length).toBe(2);
    expect(result.current.query).toBe("sea salt");
    expect(requestJson(fetchMock.mock.calls[1]?.[1])).toMatchObject({
      query: "sea salt",
      mode: "search",
    });

    act(() => {
      result.current.submit();
    });
    await expect.poll(() => fetchMock.mock.calls.length).toBe(3);
  });

  it("keeps the mode of the caller as the reader types", async () => {
    const fetchMock = vi.fn<typeof fetch>(async () =>
      jsonResponse(searchResponse([], { queryId: "q-1" })),
    );
    const client = createRelevanClient({ ...location, fetch: fetchMock });
    const { result } = await renderHook(() =>
      useRelevanSearch({ client, debounceMs: 0, mode: "search", minQueryLength: 1 }),
    );

    act(() => {
      result.current.setQuery("s");
    });

    await expect.poll(() => result.current.queryId).toBe("q-1");
    expect(requestJson(fetchMock.mock.calls[0]?.[1])).toMatchObject({ query: "s", mode: "search" });
  });

  it("falls back to mode search on an index with no autocomplete field", async () => {
    const fetchMock = vi.fn<typeof fetch>(async (_input, init) => {
      const body = requestJson(init);
      if (
        typeof body === "object" &&
        body !== null &&
        "mode" in body &&
        body.mode === "autocomplete"
      ) {
        return jsonResponse({ message: "no autocomplete field" }, { status: 400 });
      }
      return jsonResponse(searchResponse([searchHit("doc-1", {})], { queryId: "q-search" }));
    });
    const client = createRelevanClient({ ...location, fetch: fetchMock });
    const { result } = await renderHook(() => useRelevanSearch({ client, debounceMs: 0 }));

    act(() => {
      result.current.setQuery("sea");
    });

    await expect.poll(() => result.current.queryId).toBe("q-search");
    expect(result.current.error).toBeUndefined();
    expect(result.current.results).toHaveLength(1);
  });
});
