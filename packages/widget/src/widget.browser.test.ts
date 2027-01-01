import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { page, userEvent } from "vitest/browser";

import {
  EVENTS_URL,
  FEEDBACK_URL,
  SEARCH_URL,
  jsonResponse,
  location,
  requestHeader,
  requestJson,
  requestUrl,
  searchHit,
  searchResponse,
} from "./test-fixtures.js";
import { VERSION } from "./version.js";
import { type RelevanWidget, init } from "./widget.js";

const HITS = [
  searchHit("doc-no-url", { title: "A hit with no URL" }),
  searchHit("doc-keys", {
    title: "Rotate a key",
    url: "#keys",
    content: "Rotate the publishable key of an index.",
  }),
  searchHit(
    "doc-limits",
    { title: "Rate limits", url: "#limits", content: "<img src=x onerror=alert(1)>" },
    { content: ["Each key can search <em>60</em> times a minute. <b>bold</b>"] },
  ),
];

function relevanApi(hits = HITS) {
  return vi.fn<typeof fetch>(async (input, request) => {
    if (requestUrl(input) === FEEDBACK_URL) {
      return jsonResponse({ message: "Feedback recorded" });
    }
    if (requestUrl(input) === EVENTS_URL) {
      return jsonResponse({ accepted: 1, rejected: [] }, { status: 202 });
    }
    const body = requestJson(request);
    const query = typeof body === "object" && body !== null && "query" in body ? body.query : "";
    return jsonResponse(searchResponse(hits, `q-${String(query)}`));
  });
}

function callsTo(fetchMock: ReturnType<typeof relevanApi>, url: string) {
  return fetchMock.mock.calls.filter(([input]) => requestUrl(input) === url);
}

function preventNavigation(event: MouseEvent) {
  event.preventDefault();
}

describe("the widget", () => {
  let widget: RelevanWidget | undefined;

  beforeEach(() => {
    window.addEventListener("click", preventNavigation);
    sessionStorage.clear();
  });

  afterEach(() => {
    widget?.close();
    widget?.destroy();
    widget = undefined;
    window.removeEventListener("click", preventNavigation);
  });

  it("sends a click with the queryId and position by default when the reader clicks a result", async () => {
    const fetchMock = relevanApi();
    widget = init({ ...location, fetch: fetchMock, debounceMs: 0 });

    await page.getByRole("button", { name: /search/i }).click();
    await userEvent.keyboard("rate");
    const limits = page.getByRole("option", { name: /Rate limits/ });
    await expect.element(limits).toBeVisible();
    await limits.click();

    const clicks = callsTo(fetchMock, FEEDBACK_URL);
    expect(clicks.map(([, request]) => requestJson(request))).toEqual([
      {
        actionName: "click",
        queryId: "q-rate",
        objectId: "doc-limits",
        // The position in the response, which counts the hit that the widget left out.
        position: 2,
        sessionId: "session-1",
      },
    ]);
    expect(requestHeader(clicks[0]?.[1], "x-relevan-integration")).toBe(`widget/${VERSION}`);
  });

  it("labels each search with the widget and searches in autocomplete mode as the reader types", async () => {
    const fetchMock = relevanApi();
    widget = init({ ...location, fetch: fetchMock, debounceMs: 0, size: 5 });

    widget.open("keys");
    await expect.element(page.getByRole("option", { name: /Rotate a key/ })).toBeVisible();

    const [search] = callsTo(fetchMock, SEARCH_URL);
    expect(requestJson(search?.[1])).toEqual({ query: "keys", size: 5, mode: "autocomplete" });
    expect(requestHeader(search?.[1], "x-relevan-integration")).toBe(`widget/${VERSION}`);
    expect(requestHeader(search?.[1], "x-api-key")).toBe("relevan_pub_test");
  });

  it("sends a click and navigates when the reader picks a result with the arrow keys and Enter", async () => {
    const fetchMock = relevanApi();
    const navigate = vi.fn<(url: string) => void>();
    widget = init({ ...location, fetch: fetchMock, debounceMs: 0, navigate });

    widget.open("key");
    await expect.element(page.getByRole("option", { name: /Rate limits/ })).toBeVisible();
    await userEvent.keyboard("{ArrowDown}{ArrowDown}{Enter}");

    expect(navigate.mock.calls).toEqual([["#limits"]]);
    expect(callsTo(fetchMock, FEEDBACK_URL).map(([, request]) => requestJson(request))).toEqual([
      expect.objectContaining({ queryId: "q-key", objectId: "doc-limits", position: 2 }),
    ]);
  });

  it("marks the highlights and shows document text as text, not markup", async () => {
    widget = init({ ...location, fetch: relevanApi(), debounceMs: 0 });

    widget.open("limits");
    const limits = page.getByRole("option", { name: /Rate limits/ });
    await expect.element(limits).toBeVisible();
    expect(limits.element().textContent).toBe(
      "Rate limitsEach key can search 60 times a minute. <b>bold</b>",
    );
    await expect.element(limits.getByText("60", { exact: true })).toBeVisible();
    expect(limits.element().querySelectorAll("img, b")).toHaveLength(0);
    expect(limits.element().querySelector("mark")?.textContent).toBe("60");
  });

  it("shows the escaped text of a highlight once, and escaped markup as text", async () => {
    const hits = [
      searchHit(
        "doc-quote",
        { title: "Quotes", url: "#quotes", content: "plain" },
        {
          content: [
            "It&#39;s a <em>quote</em> &amp; a &lt;b&gt; tag &lt;img src=x onerror=alert(1)&gt;",
          ],
        },
      ),
    ];
    widget = init({ ...location, fetch: relevanApi(hits), debounceMs: 0 });

    widget.open("quote");
    const quotes = page.getByRole("option", { name: /Quotes/ });
    await expect.element(quotes).toBeVisible();
    expect(quotes.element().textContent).toBe(
      "QuotesIt's a quote & a <b> tag <img src=x onerror=alert(1)>",
    );
    expect(quotes.element().querySelector("mark")?.textContent).toBe("quote");
    expect(quotes.element().querySelectorAll("img, b")).toHaveLength(0);
  });

  it("opens on Ctrl+K and says when nothing matched", async () => {
    widget = init({ ...location, fetch: relevanApi([]), debounceMs: 0 });

    await userEvent.keyboard("{Control>}k{/Control}");
    const host = document.querySelector("relevan-search");
    expect(host?.shadowRoot?.activeElement?.getAttribute("role")).toBe("combobox");
    await userEvent.keyboard("zzz");

    await expect.element(page.getByText("No results for “zzz”")).toBeVisible();
  });

  it("puts the button in the container", async () => {
    const nav = document.createElement("nav");
    nav.id = "nav";
    document.body.append(nav);
    widget = init({
      ...location,
      fetch: relevanApi(),
      container: "#nav",
      placeholder: "Search docs",
    });

    await expect.element(page.getByRole("button", { name: /Search docs/ })).toBeVisible();
    expect(nav.querySelector("relevan-search")?.hasAttribute("floating")).toBe(false);
    nav.remove();
  });

  it("sends a conversion of the picked result to the events route", async () => {
    const fetchMock = relevanApi();
    widget = init({ ...location, fetch: fetchMock, debounceMs: 0 });

    widget.open("key");
    await page.getByRole("option", { name: /Rotate a key/ }).click();
    const sent = await widget.reportConversion({ label: "signup" });

    expect(sent).toBe(true);
    const [conversion] = callsTo(fetchMock, EVENTS_URL);
    expect(requestHeader(conversion?.[1], "x-relevan-integration")).toBe(`widget/${VERSION}`);
    expect(requestJson(conversion?.[1])).toMatchObject({
      events: [
        {
          action_name: "conversion",
          query_id: "q-key",
          event_attributes: {
            object: { object_id: "doc-keys" },
            position: { ordinal: 1 },
            relevan: { label: "signup" },
          },
        },
      ],
    });
  });

  it("sends a conversion on the submit of a form marked with data-relevan-conversion", async () => {
    const fetchMock = relevanApi();
    widget = init({ ...location, fetch: fetchMock, debounceMs: 0 });
    widget.open("key");
    await page.getByRole("option", { name: /Rotate a key/ }).click();
    const form = document.createElement("form");
    form.dataset["relevanConversion"] = "signup";
    form.addEventListener("submit", (event) => {
      event.preventDefault();
    });
    document.body.append(form);

    form.requestSubmit();

    await vi.waitFor(() => {
      expect(callsTo(fetchMock, EVENTS_URL)).toHaveLength(1);
    });
    expect(requestJson(callsTo(fetchMock, EVENTS_URL)[0]?.[1])).toMatchObject({
      events: [{ action_name: "conversion", event_attributes: { relevan: { label: "signup" } } }],
    });
    form.remove();
  });
});
