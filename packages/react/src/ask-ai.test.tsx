import { beforeEach, describe, expect, it } from "vitest";
import { render } from "vitest-browser-react";

import { AskAi } from "./ask-ai.js";
import { agentPage, ask, callsTo, configPage, fakeApi, location } from "./ask-test-fixtures.js";
import { createRelevanAskClient } from "./client.js";
import { answerParts, jsonResponse, requestJson } from "./test-fixtures.js";
import { VERSION } from "./version.js";

describe("the answer of AskAi", () => {
  beforeEach(() => {
    sessionStorage.clear();
  });

  it("streams an answer and shows its citations as links to the result pages", async () => {
    const fetchMock = fakeApi(
      answerParts("Install the gem [1]. Then set the key [2].", [agentPage, configPage]),
    );
    const client = createRelevanAskClient({ ...location, fetch: fetchMock });
    const screen = await render(<AskAi client={client} />);

    await ask(screen, "How do I install the agent?");

    const citation = screen.getByRole("link", { name: "Source 1: Install the agent" });
    await expect.element(citation).toHaveAttribute("href", "https://docs.acme.test/agent");
    await expect.element(citation).toHaveTextContent("[1]");
    await expect
      .element(screen.getByRole("link", { name: "Source 2: Configuration" }))
      .toHaveAttribute("href", "https://docs.acme.test/config");
    const sources = screen.getByRole("navigation", { name: "Sources" });
    await expect.element(sources.getByRole("link", { name: "Install the agent" })).toBeVisible();
    await expect.element(sources.getByRole("link", { name: "Configuration" })).toBeVisible();

    const [askCall] = callsTo(fetchMock, "ask");
    expect(requestJson(askCall?.[1])).toMatchObject({
      messages: [{ role: "user", parts: [{ type: "text", text: "How do I install the agent?" }] }],
    });
    expect(askCall?.[1]?.headers).toMatchObject({
      "x-api-key": "relevan_pub_test",
      "x-relevan-integration": `react/${VERSION}`,
    });
  });

  it("renders raw HTML in the answer as text, not as elements", async () => {
    const html =
      '<img src="x" onerror="window.__pwned = true"><script>window.__pwned = true</script><b>bold</b>';
    const client = createRelevanAskClient({
      ...location,
      fetch: fakeApi(answerParts(`${html} [1]`, [agentPage])),
    });
    const screen = await render(<AskAi client={client} />);

    await ask(screen, "Agent?");

    await expect.element(screen.getByText(html, { exact: false })).toBeVisible();
    const answer = screen.container.querySelector(".relevan-ask__answer");
    expect(answer?.querySelector("img, script, b")).toBeNull();
    expect(Reflect.get(window, "__pwned")).toBeUndefined();
  });

  it("shows a citation followed by an escaped colon as [n]:", async () => {
    const client = createRelevanAskClient({
      ...location,
      fetch: fakeApi(answerParts("Install the gem [1]\\: it adds the agent.", [agentPage])),
    });
    const screen = await render(<AskAi client={client} />);

    await ask(screen, "Agent?");

    await expect
      .element(screen.getByRole("link", { name: "Source 1: Install the agent" }))
      .toBeVisible();
    const answer = screen.container.querySelector(".relevan-ask__answer");
    expect(answer?.textContent).toBe("Install the gem [1]: it adds the agent.");
  });

  it("links only the result pages and the site, not other domains", async () => {
    const client = createRelevanAskClient({
      ...location,
      fetch: fakeApi(
        answerParts(
          "See [the guide](https://docs.acme.test/guide), [this](https://evil.example/steal) and [js](javascript:alert(1)) [1].",
          [agentPage],
        ),
      ),
    });
    const screen = await render(<AskAi client={client} />);

    await ask(screen, "Agent?");

    await expect
      .element(screen.getByRole("link", { name: "the guide" }))
      .toHaveAttribute("href", "https://docs.acme.test/guide");
    await expect.element(screen.getByText("this", { exact: true })).toBeVisible();
    const hrefs = [...screen.container.querySelectorAll("a")].map((link) =>
      link.getAttribute("href"),
    );
    expect(hrefs.some((href) => href?.includes("evil.example") === true)).toBe(false);
    // oxlint-disable-next-line eslint/no-script-url -- the test checks that no link has this scheme
    expect(hrefs.some((href) => href?.startsWith("javascript:") === true)).toBe(false);
  });

  it("gives a close reason that it does not know a default text", async () => {
    const fetchMock = fakeApi([
      { type: "start", messageMetadata: { turnId: "t-1" } },
      {
        type: "finish",
        messageMetadata: { turnId: "t-1", outcome: "results_only", closeReason: "new_reason" },
      },
    ]);
    const screen = await render(
      <AskAi
        client={createRelevanAskClient({ ...location, fetch: fetchMock })}
        labels={{ closeReasonOther: "Nope." }}
      />,
    );

    await ask(screen, "Agent?");

    await expect.element(screen.getByText("Nope.")).toBeVisible();
  });

  it("shows the text of an error status", async () => {
    const client = createRelevanAskClient({
      ...location,
      fetch: async () => jsonResponse({ message: "Not Found" }, { status: 404 }),
    });
    const screen = await render(<AskAi client={client} />);

    await ask(screen, "Agent?");

    await expect
      .element(screen.getByRole("alert"))
      .toHaveTextContent("AI answers are not available on this site.");
  });
});
