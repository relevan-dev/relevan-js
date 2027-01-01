import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render } from "vitest-browser-react";
import { userEvent } from "vitest/browser";

import { RelevanProvider } from "./provider.js";
import { ROUTE_SESSION_STORAGE_KEY } from "./route-client.js";
import { SearchBox } from "./search-box.js";
import { SearchResults } from "./search-results.js";
import {
  jsonResponse,
  requestJson,
  requestUrl,
  searchHit,
  searchResponse,
  wait,
} from "./test-fixtures.js";

const HITS = [
  searchHit("doc-keys", { title: "Rotate a key", url: "/docs/keys", summary: "Rotate a key." }),
  searchHit("doc-limits", { title: "Rate limits", url: "/docs/limits" }),
];

function routeApi() {
  return vi.fn<typeof fetch>(async (input) => {
    if (requestUrl(input).endsWith("/search")) {
      return jsonResponse(searchResponse(HITS, { queryId: "q-route", sessionId: "s-route" }));
    }
    return jsonResponse({ ok: true }, { status: 202 });
  });
}

function bodiesTo(fetchMock: ReturnType<typeof routeApi>, path: string): unknown[] {
  return fetchMock.mock.calls
    .filter(([input]) => requestUrl(input) === path)
    .map(([, init]) => requestJson(init));
}

function preventNavigation(event: MouseEvent) {
  event.preventDefault();
}

describe("the components report feedback with no code in the page", () => {
  let fetchMock: ReturnType<typeof routeApi>;

  beforeEach(() => {
    fetchMock = routeApi();
    vi.stubGlobal("fetch", fetchMock);
    sessionStorage.clear();
    document.addEventListener("click", preventNavigation);
  });

  afterEach(() => {
    document.removeEventListener("click", preventNavigation);
    vi.unstubAllGlobals();
  });

  it("<SearchResults> posts a click on a result to the route, with the queryId and position", async () => {
    const screen = await render(
      <SearchResults
        response={searchResponse(HITS, { queryId: "q-server", sessionId: "s-server" })}
        snippetField="summary"
      />,
    );

    await expect.element(screen.getByText("Rotate a key.")).toBeVisible();
    await screen.getByRole("link", { name: "Rate limits" }).click();

    await expect
      .poll(() => bodiesTo(fetchMock, "/api/relevan/click"))
      .toEqual([
        { queryId: "q-server", objectId: "doc-limits", position: 1, sessionId: "s-server" },
      ]);
    const init = fetchMock.mock.calls[0]?.[1];
    expect(init).toMatchObject({ keepalive: true, credentials: "same-origin" });
  });

  it("<SearchBox> suggests as the reader types, and reports the click of the picked suggestion", async () => {
    const onSelect = vi.fn();
    const screen = await render(
      <RelevanProvider route="/search-api" index="docs">
        <SearchBox placeholder="Search the docs" onSelect={onSelect} />
      </RelevanProvider>,
    );

    await userEvent.type(screen.getByRole("combobox", { name: "Search the docs" }), "rate");
    await expect.element(screen.getByRole("option", { name: "Rate limits" })).toBeVisible();
    await userEvent.keyboard("{ArrowDown}{ArrowDown}{Enter}");

    expect(bodiesTo(fetchMock, "/search-api/search").at(-1)).toEqual({
      index: "docs",
      query: "rate",
      size: 5,
      mode: "autocomplete",
    });
    await expect
      .poll(() => bodiesTo(fetchMock, "/search-api/click"))
      .toEqual([{ index: "docs", queryId: "q-route", objectId: "doc-limits", position: 1 }]);
    expect(onSelect).toHaveBeenCalledWith(HITS[1], 1);
  });

  it("<SearchBox> waits for 2 characters, and runs a full search on Enter with no picked suggestion", async () => {
    const screen = await render(<SearchBox placeholder="Search" />);
    const input = screen.getByRole("combobox");

    await userEvent.type(input, "r");
    await wait(300);
    expect(bodiesTo(fetchMock, "/api/relevan/search")).toEqual([]);

    await userEvent.type(input, "a");
    await expect
      .poll(() => bodiesTo(fetchMock, "/api/relevan/search"))
      .toEqual([{ query: "ra", size: 5, mode: "autocomplete" }]);
    await userEvent.keyboard("{Enter}");

    await expect
      .poll(() => bodiesTo(fetchMock, "/api/relevan/search").at(-1))
      .toEqual({ query: "ra", size: 5, mode: "search" });
    await expect.element(screen.getByRole("option", { name: "Rate limits" })).toBeVisible();
  });

  it("<SearchBox> keeps the mode and the minimum length that the page sets", async () => {
    const screen = await render(
      <SearchBox placeholder="Search" mode="search" minQueryLength={1} />,
    );

    await userEvent.type(screen.getByRole("combobox"), "r");

    await expect
      .poll(() => bodiesTo(fetchMock, "/api/relevan/search"))
      .toEqual([{ query: "r", size: 5, mode: "search" }]);
  });

  it("<SearchBox> reports a mouse click on a suggestion", async () => {
    const screen = await render(<SearchBox placeholder="Search" />);

    await userEvent.type(screen.getByRole("combobox"), "key");
    await screen.getByRole("link", { name: "Rotate a key" }).click();

    await expect
      .poll(() => bodiesTo(fetchMock, "/api/relevan/click"))
      .toEqual([{ queryId: "q-route", objectId: "doc-keys", position: 0 }]);
  });

  it("keeps the session in sessionStorage, not a cookie, when the reader declined cookies", async () => {
    const screen = await render(
      <RelevanProvider sessionCookie={false}>
        <SearchBox placeholder="Search" />
      </RelevanProvider>,
    );

    await userEvent.type(screen.getByRole("combobox"), "ab");
    await expect.poll(() => sessionStorage.getItem(ROUTE_SESSION_STORAGE_KEY)).toBe("s-route");
    await userEvent.type(screen.getByRole("combobox"), "c");

    await expect
      .poll(() => bodiesTo(fetchMock, "/api/relevan/search").at(-1))
      .toMatchObject({
        query: "abc",
        sessionId: "s-route",
      });
    const headers = new Headers(fetchMock.mock.calls.at(-1)?.[1]?.headers);
    expect(headers.get("x-relevan-session")).toBe("storage");
  });
});
