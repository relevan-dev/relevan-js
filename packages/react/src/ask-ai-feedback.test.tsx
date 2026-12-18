import { SESSION_STORAGE_KEY } from "@relevan-dev/client";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render } from "vitest-browser-react";

import { AskAi } from "./ask-ai.js";
import {
  agentPage,
  ask,
  askBody,
  callsTo,
  configPage,
  fakeApi,
  location,
  stayOnPage,
} from "./ask-test-fixtures.js";
import { createRelevanAskClient } from "./client.js";
import { answerParts, requestJson } from "./test-fixtures.js";
import { VERSION } from "./version.js";

describe("the feedback of AskAi", () => {
  beforeEach(() => {
    sessionStorage.clear();
  });

  it("posts a thumbs up by default with the turnId and the queryId of the answer", async () => {
    const fetchMock = fakeApi(
      answerParts("Install the gem [1].", [agentPage], { turnId: "turn-9" }),
    );
    const client = createRelevanAskClient({ ...location, fetch: fetchMock });
    const screen = await render(<AskAi client={client} />);

    await ask(screen, "How do I install the agent?");
    const helpful = screen.getByRole("button", { name: "Helpful" });
    await helpful.click();

    await expect.element(helpful).toHaveAttribute("aria-pressed", "true");
    await expect.element(screen.getByText("Thanks for the feedback.")).toBeVisible();
    await vi.waitFor(() => {
      expect(callsTo(fetchMock, "ask/feedback")).toHaveLength(1);
    });
    const [ratingCall] = callsTo(fetchMock, "ask/feedback");
    expect(requestJson(ratingCall?.[1])).toEqual({
      turnId: "turn-9",
      queryId: "q-ask-1",
      rating: "up",
    });
    expect(ratingCall?.[1]?.headers).toMatchObject({
      "x-api-key": "relevan_pub_test",
      "x-relevan-integration": `react/${VERSION}`,
    });

    await screen.getByRole("button", { name: "Not helpful" }).click();
    await vi.waitFor(() => {
      expect(callsTo(fetchMock, "ask/feedback")).toHaveLength(2);
    });
    expect(requestJson(callsTo(fetchMock, "ask/feedback")[1]?.[1])).toMatchObject({
      rating: "down",
    });
  });

  it("hides the thumbs when thumbs is false", async () => {
    const client = createRelevanAskClient({
      ...location,
      fetch: fakeApi(answerParts("Yes [1].", [agentPage])),
    });
    const screen = await render(<AskAi client={client} thumbs={false} />);

    await ask(screen, "Agent?");

    await expect
      .element(screen.getByRole("link", { name: "Source 1: Install the agent" }))
      .toBeVisible();
    expect(screen.container.querySelector("button[aria-pressed]")).toBeNull();
  });

  it("sends click feedback for a click on a cited page", async () => {
    const fetchMock = fakeApi(answerParts("Set the key [2].", [configPage]));
    const client = createRelevanAskClient({ ...location, fetch: fetchMock });
    const screen = await render(<AskAi client={client} />);
    await ask(screen, "Config?");
    const citation = screen.getByRole("link", { name: "Source 2: Configuration" });
    await expect.element(citation).toBeVisible();
    // Stay on the test page.
    stayOnPage(citation.element());

    await citation.click();

    await vi.waitFor(() => {
      expect(callsTo(fetchMock, "feedback")).toHaveLength(1);
    });
    expect(requestJson(callsTo(fetchMock, "feedback")[0]?.[1])).toMatchObject({
      actionName: "click",
      queryId: "q-ask-1",
      objectId: "doc-config",
      position: 3,
    });
  });

  it("explains a close reason and shows the top results", async () => {
    const fetchMock = fakeApi([
      {
        type: "start",
        messageMetadata: { conversationId: "c-1", turnId: "t-1", sessionId: "s-1" },
      },
      { type: "data-relevan-results", data: [agentPage, configPage] },
      {
        type: "finish",
        messageMetadata: {
          turnId: "t-1",
          outcome: "results_only",
          closeReason: "daily_answer_cap",
        },
      },
    ]);
    const screen = await render(
      <AskAi client={createRelevanAskClient({ ...location, fetch: fetchMock })} />,
    );

    await ask(screen, "Agent?");

    await expect
      .element(
        screen.getByText(
          "AI answers have reached their limit for today. Here are the top results.",
        ),
      )
      .toBeVisible();
    const results = screen.getByRole("navigation", { name: "Top results" });
    stayOnPage(results.getByRole("link", { name: "Configuration" }).element());
    await results.getByRole("link", { name: "Configuration" }).click();
    await vi.waitFor(() => {
      expect(callsTo(fetchMock, "feedback")).toHaveLength(1);
    });
    expect(screen.container.querySelector("button[aria-pressed]")).toBeNull();
  });

  it("sends the search session, keeps the session of the answer, and keeps the conversation for the tab", async () => {
    sessionStorage.setItem(SESSION_STORAGE_KEY, "s-search");
    const fetchMock = fakeApi(answerParts("Yes [1].", [agentPage], { sessionId: "s-answer" }));
    const client = createRelevanAskClient({ ...location, fetch: fetchMock });
    const first = await render(<AskAi client={client} />);

    await ask(first, "Agent?");
    await expect
      .element(first.getByRole("link", { name: "Source 1: Install the agent" }))
      .toBeVisible();

    expect(requestJson(callsTo(fetchMock, "ask")[0]?.[1])).toMatchObject({ sessionId: "s-search" });
    expect(sessionStorage.getItem(SESSION_STORAGE_KEY)).toBe("s-answer");
    await first.unmount();

    const second = await render(<AskAi client={client} />);
    await expect.element(second.getByText("Agent?")).toBeVisible();
    await ask(second, "And the config?");
    await vi.waitFor(() => {
      expect(callsTo(fetchMock, "ask")).toHaveLength(2);
    });
    const followUp = requestJson(callsTo(fetchMock, "ask")[1]?.[1]);
    const firstBody = askBody(callsTo(fetchMock, "ask")[0]?.[1]);
    expect(followUp).toMatchObject({
      id: firstBody.id,
      sessionId: "s-answer",
      messages: [
        { role: "user", parts: [{ type: "text", text: "Agent?" }] },
        { role: "assistant", parts: [{ type: "text", text: "Yes [1]." }] },
        { role: "user", parts: [{ type: "text", text: "And the config?" }] },
      ],
    });

    await second.getByRole("button", { name: "New conversation" }).click();
    await expect.element(second.getByText("Agent?")).not.toBeInTheDocument();
    await ask(second, "Fresh?");
    await vi.waitFor(() => {
      expect(callsTo(fetchMock, "ask")).toHaveLength(3);
    });
    const fresh = askBody(callsTo(fetchMock, "ask")[2]?.[1]);
    expect(fresh.id).not.toBe(firstBody.id);
    expect(fresh.messages).toHaveLength(1);
  });
});
