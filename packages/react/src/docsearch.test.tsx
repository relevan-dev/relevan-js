import { DocSearch } from "@docsearch/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render } from "vitest-browser-react";
import { userEvent } from "vitest/browser";

import { createRelevanClient } from "./client.js";
import { relevanDocSearchProps } from "./docsearch.js";
import {
  jsonResponse,
  requestJson,
  requestQuery,
  requestUrl,
  searchHit,
  searchResponse,
} from "./test-fixtures.js";

const location = {
  apiBaseUrl: "https://api.example.test",
  orgSlug: "acme",
  indexName: "docs",
  publishableKey: "relevan_pub_test",
};

const FEEDBACK_URL = "https://api.example.test/v1/public/acme/indexes/docs/feedback";

const HITS = [
  searchHit("doc-keys", {
    title: "Rotate a key",
    url: "https://docs.example.test/keys",
    category: "Guides",
    content: "Rotate the publishable key of an index from the console.",
  }),
  searchHit("doc-limits", {
    title: "Rate limits",
    url: "https://docs.example.test/limits",
    category: "Reference",
    content: "Each key can search <b>60</b> times a minute.",
  }),
];

/** Longer than the gap between two typed keys on a slow test machine, so one search runs for each test query. */
const TYPING_DEBOUNCE_MS = 300;

function relevanApi() {
  return vi.fn<typeof fetch>(async (input, init) => {
    if (requestUrl(input) === FEEDBACK_URL) {
      return jsonResponse({ message: "Feedback recorded" });
    }
    const query = requestQuery(init) ?? "";
    return jsonResponse(searchResponse(HITS, { queryId: `q-${query}` }));
  });
}

function feedbackBodies(fetchMock: ReturnType<typeof relevanApi>): unknown[] {
  return fetchMock.mock.calls
    .filter(([input]) => requestUrl(input) === FEEDBACK_URL)
    .map(([, init]) => requestJson(init));
}

function preventNavigation(event: MouseEvent) {
  event.preventDefault();
}

describe(relevanDocSearchProps, () => {
  beforeEach(() => {
    window.addEventListener("click", preventNavigation);
    localStorage.clear();
  });

  afterEach(() => {
    window.removeEventListener("click", preventNavigation);
  });

  it("renders the Relevan results in the real DocSearch modal and sends a click on a selection", async () => {
    const fetchMock = relevanApi();
    const client = createRelevanClient({ ...location, fetch: fetchMock });
    const props = relevanDocSearchProps({ client, debounceMs: TYPING_DEBOUNCE_MS });
    const screen = await render(<DocSearch {...props} />);

    await screen.getByRole("button", { name: /search/i }).click();
    await userEvent.keyboard("rate");

    const limits = screen.getByRole("link", { name: /Rate limits/ });
    await expect.element(limits).toHaveAttribute("href", "https://docs.example.test/limits");
    await expect.element(screen.getByText("Guides")).toBeVisible();
    await expect.element(screen.getByText("Reference")).toBeVisible();
    await expect
      .element(limits)
      .toHaveTextContent("Each key can search <b>60</b> times a minute.Reference > Rate limits");
    await expect.element(screen.getByRole("link", { name: /Rotate a key/ })).toBeVisible();
    expect(fetchMock).toHaveBeenCalledTimes(1);

    await limits.click();

    await expect
      .poll(() => feedbackBodies(fetchMock))
      .toEqual([
        {
          actionName: "click",
          queryId: "q-rate",
          objectId: "doc-limits",
          position: 1,
          sessionId: "session-1",
        },
      ]);
  });

  it("shows the characters of an escaped highlight as the reader wrote them", async () => {
    const hit = {
      ...searchHit("doc-quotes", {
        title: "Quotes",
        url: "https://docs.example.test/quotes",
        category: "Guides",
        content: "unused",
      }),
      highlights: {
        content: ["It&#39;s a <em>quote</em> &amp; a &lt;b&gt; tag"],
      },
    };
    const fetchMock = vi.fn<typeof fetch>(async () =>
      jsonResponse(searchResponse([hit], { queryId: "q-quote" })),
    );
    const client = createRelevanClient({ ...location, fetch: fetchMock });
    const props = relevanDocSearchProps({ client, debounceMs: TYPING_DEBOUNCE_MS });
    const screen = await render(<DocSearch {...props} />);

    await screen.getByRole("button", { name: /search/i }).click();
    await userEvent.keyboard("quote");

    const result = screen.getByRole("link", { name: /Quotes/ });
    await expect.element(result).toHaveTextContent("It's a quote & a <b> tagGuides > Quotes");
    const mark = result.element().querySelector("mark");
    expect(mark?.textContent).toBe("quote");
    expect(result.element().querySelector("b")).toBeNull();
  });

  it("sends a click and navigates when the reader presses Enter on a result", async () => {
    const fetchMock = relevanApi();
    const navigate = vi.fn<(url: string) => void>();
    const client = createRelevanClient({ ...location, fetch: fetchMock });
    const props = relevanDocSearchProps({ client, debounceMs: TYPING_DEBOUNCE_MS, navigate });
    const screen = await render(<DocSearch {...props} />);

    await screen.getByRole("button", { name: /search/i }).click();
    await userEvent.keyboard("key");
    await expect.element(screen.getByRole("link", { name: /Rotate a key/ })).toBeVisible();
    await userEvent.keyboard("{Enter}");

    await expect.poll(() => navigate.mock.calls).toEqual([["https://docs.example.test/keys"]]);
    expect(feedbackBodies(fetchMock)).toEqual([
      {
        actionName: "click",
        queryId: "q-key",
        objectId: "doc-keys",
        position: 0,
        sessionId: "session-1",
      },
    ]);
  });
});
