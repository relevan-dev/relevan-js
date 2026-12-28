import { beforeEach, describe, expect, it, vi } from "vitest";
import { render } from "vitest-browser-react";

import { AskAi } from "./ask-ai.js";
import {
  agentPage,
  ask,
  callsTo,
  configPage,
  fakeApi,
  location,
  stayOnPage,
} from "./ask-test-fixtures.js";
import { createRelevanAskClient } from "./client.js";
import { answerParts, requestJson, requestUrl } from "./test-fixtures.js";

/** A cited page of another index that the Ask AI setting of the docs index lists. */
const blogPost = {
  ref: 3,
  objectId: "post-7",
  queryId: "q-blog-1",
  position: 1,
  url: "https://blog.acme.test/agent-launch",
  title: "The agent launch",
  indexName: "blog",
  source: "Blog",
};

/** Maps a docs URL to its path, as a dev or preview site does. Leaves other hosts as they are. */
function docsPath(url: string): string {
  const parsed = new URL(url);
  return parsed.hostname === "docs.acme.test" ? parsed.pathname : url;
}

describe("the links and clicks of AskAi with other indexes", () => {
  beforeEach(() => {
    sessionStorage.clear();
  });

  it("gives each link to a page the href of mapUrl", async () => {
    const client = createRelevanAskClient({
      ...location,
      fetch: fakeApi(
        answerParts("Install it [1]. See [the config](https://docs.acme.test/config) [2].", [
          agentPage,
          configPage,
          blogPost,
        ]),
      ),
    });
    const screen = await render(<AskAi client={client} mapUrl={docsPath} />);

    await ask(screen, "How do I install the agent?");

    await expect
      .element(screen.getByRole("link", { name: "Source 1: Install the agent" }))
      .toHaveAttribute("href", "/agent");
    await expect
      .element(screen.getByRole("link", { name: "the config" }))
      .toHaveAttribute("href", "/config");
    const sources = screen.getByRole("navigation", { name: "Sources" });
    await expect
      .element(sources.getByRole("link", { name: "Configuration" }))
      .toHaveAttribute("href", "/config");
    await expect
      .element(sources.getByRole("link", { name: "The agent launch" }))
      .toHaveAttribute("href", "https://blog.acme.test/agent-launch");
  });

  it("keeps a link to a page that is not a result or an allowed origin as text", async () => {
    const client = createRelevanAskClient({
      ...location,
      fetch: fakeApi(answerParts("See [this](https://evil.test/agent) [1].", [agentPage])),
    });
    const screen = await render(<AskAi client={client} mapUrl={docsPath} />);

    await ask(screen, "Agent?");

    await expect.element(screen.getByText("this")).toBeVisible();
    expect(screen.container.querySelector('a[href*="evil.test"]')).toBeNull();
  });

  it("sends a click on a page of another index to the feedback route of that index", async () => {
    const fetchMock = fakeApi(
      answerParts("Install it [1]. It launched in May [3].", [agentPage, blogPost]),
    );
    const client = createRelevanAskClient({ ...location, fetch: fetchMock });
    const screen = await render(<AskAi client={client} />);

    await ask(screen, "When did the agent launch?");
    const blogCitation = screen.getByRole("link", { name: "Source 3: The agent launch" });
    stayOnPage(blogCitation.element());
    await blogCitation.click();
    const docsCitation = screen.getByRole("link", { name: "Source 1: Install the agent" });
    stayOnPage(docsCitation.element());
    await docsCitation.click();

    const blogFeedback = "https://api.example.test/v1/public/acme/indexes/blog/feedback";
    await vi.waitFor(() => {
      expect(
        fetchMock.mock.calls.filter(([input]) => requestUrl(input) === blogFeedback),
      ).toHaveLength(1);
      expect(callsTo(fetchMock, "feedback")).toHaveLength(1);
    });
    const blogCall = fetchMock.mock.calls.find(([input]) => requestUrl(input) === blogFeedback);
    expect(requestJson(blogCall?.[1])).toMatchObject({
      actionName: "click",
      queryId: "q-blog-1",
      objectId: "post-7",
      position: 1,
    });
    expect(blogCall?.[1]?.headers).toMatchObject({ "x-api-key": "relevan_pub_test" });
    expect(requestJson(callsTo(fetchMock, "feedback")[0]?.[1])).toMatchObject({
      queryId: "q-ask-1",
      objectId: "doc-agent",
    });
  });
});
