import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render } from "vitest-browser-vue";
import { userEvent } from "vitest/browser";
import { defineComponent, h, withDirectives, resolveDirective } from "vue";

import { createRelevan } from "./plugin.js";
import { publishableClient } from "./publishable-client.js";
import { RelevanResults } from "./results.js";
import { ROUTE_SESSION_STORAGE_KEY } from "./route-client.js";
import { RelevanSearchBox } from "./search-box.js";
import {
  jsonResponse,
  requestJson,
  requestUrl,
  searchHit,
  searchResponse,
  wait,
} from "./test-fixtures.js";
import { useReportConversion } from "./use-report-conversion.js";
import { VERSION } from "./version.js";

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

  it("<RelevanResults> posts a click on a result to the route, with the queryId and position", async () => {
    const screen = await render(RelevanResults, {
      props: {
        response: searchResponse(HITS, { queryId: "q-server", sessionId: "s-server" }),
        snippetField: "summary",
      },
      global: { plugins: [createRelevan()] },
    });

    await expect.element(screen.getByText("Rotate a key.")).toBeVisible();
    await screen.getByRole("link", { name: "Rate limits" }).click();

    await expect
      .poll(() => bodiesTo(fetchMock, "/api/relevan/click"))
      .toEqual([
        { queryId: "q-server", objectId: "doc-limits", position: 1, sessionId: "s-server" },
      ]);
    expect(fetchMock.mock.calls[0]?.[1]).toMatchObject({
      keepalive: true,
      credentials: "same-origin",
    });
  });

  it("<RelevanResults> works with no plugin, on the default route", async () => {
    const screen = await render(RelevanResults, {
      props: { response: searchResponse(HITS, { queryId: "q-default" }) },
    });

    await screen.getByRole("link", { name: "Rotate a key" }).click();

    await expect
      .poll(() => bodiesTo(fetchMock, "/api/relevan/click"))
      .toEqual([
        { queryId: "q-default", objectId: "doc-keys", position: 0, sessionId: "session-1" },
      ]);
  });

  it("<RelevanSearchBox> suggests as the reader types, and reports the click of a suggestion picked with Enter", async () => {
    const onSelect = vi.fn();
    const screen = await render(RelevanSearchBox, {
      props: { placeholder: "Search the docs", onSelect },
      global: { plugins: [createRelevan({ route: "/search-api", index: "docs" })] },
    });

    const input = screen.getByRole("combobox", { name: "Search the docs" });
    await userEvent.fill(input, "rate");
    await expect.element(screen.getByRole("option", { name: "Rate limits" })).toBeVisible();
    expect(bodiesTo(fetchMock, "/search-api/search")).toEqual([
      { index: "docs", query: "rate", size: 5, mode: "autocomplete" },
    ]);
    await userEvent.keyboard("{ArrowDown}{ArrowDown}");
    await expect.element(input).toHaveAttribute("aria-activedescendant");
    await userEvent.keyboard("{Enter}");

    await expect
      .poll(() => bodiesTo(fetchMock, "/search-api/click"))
      .toEqual([
        {
          index: "docs",
          queryId: "q-route",
          objectId: "doc-limits",
          position: 1,
          sessionId: "s-route",
        },
      ]);
    expect(onSelect).toHaveBeenCalledWith(HITS[1], 1);
  });

  it("<RelevanSearchBox> waits for 2 characters, and runs a full search on Enter with no picked suggestion", async () => {
    const screen = await render(RelevanSearchBox, {
      props: { placeholder: "Search" },
      global: { plugins: [createRelevan()] },
    });
    const input = screen.getByRole("combobox");

    await userEvent.fill(input, "r");
    await wait(300);
    expect(bodiesTo(fetchMock, "/api/relevan/search")).toEqual([]);

    await userEvent.fill(input, "ra");
    await expect
      .poll(() => bodiesTo(fetchMock, "/api/relevan/search"))
      .toEqual([{ query: "ra", size: 5, mode: "autocomplete" }]);
    await userEvent.keyboard("{Enter}");

    await expect
      .poll(() => bodiesTo(fetchMock, "/api/relevan/search").at(-1))
      .toEqual({ query: "ra", size: 5, mode: "search" });
    await expect.element(screen.getByRole("option", { name: "Rate limits" })).toBeVisible();
  });

  it("<RelevanSearchBox> keeps the mode and the minimum length that the page sets", async () => {
    const screen = await render(RelevanSearchBox, {
      props: { placeholder: "Search", mode: "search", minQueryLength: 1 },
      global: { plugins: [createRelevan()] },
    });

    await userEvent.fill(screen.getByRole("combobox"), "r");

    await expect
      .poll(() => bodiesTo(fetchMock, "/api/relevan/search"))
      .toEqual([{ query: "r", size: 5, mode: "search" }]);
  });

  it("<RelevanSearchBox> reports a mouse click on a suggestion", async () => {
    const screen = await render(RelevanSearchBox, {
      props: { placeholder: "Search" },
      global: { plugins: [createRelevan()] },
    });

    await userEvent.fill(screen.getByRole("combobox"), "keys");
    await screen.getByRole("link", { name: "Rotate a key" }).click();

    await expect
      .poll(() => bodiesTo(fetchMock, "/api/relevan/click"))
      .toEqual([{ queryId: "q-route", objectId: "doc-keys", position: 0, sessionId: "s-route" }]);
  });

  it("v-relevan-click reports a click on markup of the page's own", async () => {
    const Card = defineComponent(() => {
      const directive = resolveDirective("relevan-click");
      return () =>
        withDirectives(h("button", { type: "button" }, "Open"), [
          [directive, { queryId: "q-own", objectId: "sku-9", position: 3 }],
        ]);
    });
    const screen = await render(Card, { global: { plugins: [createRelevan()] } });

    await screen.getByRole("button", { name: "Open" }).click();

    await expect
      .poll(() => bodiesTo(fetchMock, "/api/relevan/click"))
      .toEqual([{ queryId: "q-own", objectId: "sku-9", position: 3 }]);
  });

  it("keeps the session in sessionStorage, and sets no cookie, when the reader declines the cookie", async () => {
    let consent = true;
    const screen = await render(RelevanSearchBox, {
      props: { placeholder: "Search" },
      global: { plugins: [createRelevan({ sessionCookie: () => consent })] },
    });
    consent = false;

    await userEvent.fill(screen.getByRole("combobox"), "keys");
    await expect.element(screen.getByRole("option", { name: "Rotate a key" })).toBeVisible();

    const init = fetchMock.mock.calls[0]?.[1];
    expect(new Headers(init?.headers).get("x-relevan-session")).toBe("storage");
    expect(sessionStorage.getItem(ROUTE_SESSION_STORAGE_KEY)).toBe("s-route");
  });

  it("useReportConversion posts the conversion to the route in one call", async () => {
    const Signup = defineComponent(() => {
      const reportConversion = useReportConversion();
      return () =>
        h(
          "button",
          { type: "button", onClick: async () => reportConversion({ label: "signup" }) },
          "Sign up",
        );
    });
    const screen = await render(Signup, { global: { plugins: [createRelevan()] } });

    await screen.getByRole("button", { name: "Sign up" }).click();

    await expect
      .poll(() => bodiesTo(fetchMock, "/api/relevan/conversion"))
      .toEqual([{ label: "signup" }]);
  });

  it("with no server, searches and clicks with the publishable key and the vue integration label", async () => {
    const screen = await render(RelevanSearchBox, {
      props: { placeholder: "Search" },
      global: {
        plugins: [
          createRelevan({
            index: "docs",
            client: publishableClient({ publishableKey: "relevan_pub_x", orgSlug: "acme" }),
          }),
        ],
      },
    });

    await userEvent.fill(screen.getByRole("combobox"), "keys");
    await screen.getByRole("link", { name: "Rotate a key" }).click();

    const base = "https://api.relevan.dev/v1/public/acme/indexes/docs";
    await expect
      .poll(() => bodiesTo(fetchMock, `${base}/feedback`))
      .toEqual([
        {
          actionName: "click",
          queryId: "q-route",
          objectId: "doc-keys",
          position: 0,
          sessionId: "s-route",
        },
      ]);
    const [, init] = fetchMock.mock.calls[0] ?? [];
    expect(new Headers(init?.headers).get("x-relevan-integration")).toBe(`vue/${VERSION}`);
  });
});
