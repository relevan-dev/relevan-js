import { StrictMode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render } from "vitest-browser-react";

import { AskAi } from "./ask-ai.js";
import { agentPage, ask, askBody, callsTo, fakeApi, location } from "./ask-test-fixtures.js";
import { createRelevanAskClient } from "./client.js";
import { answerParts, requestJson } from "./test-fixtures.js";

describe("the initial question of AskAi", () => {
  beforeEach(() => {
    sessionStorage.clear();
  });

  it("asks the initial question when the panel opens and shows its answer", async () => {
    const fetchMock = fakeApi(answerParts("Install the gem [1].", [agentPage]));
    const client = createRelevanAskClient({ ...location, fetch: fetchMock });
    const screen = await render(
      <AskAi client={client} initialQuestion="  How do I install it?  " />,
    );

    await expect
      .element(screen.getByRole("link", { name: "Source 1: Install the agent" }))
      .toBeVisible();
    await expect.element(screen.getByText("How do I install it?")).toBeVisible();
    await expect.element(screen.getByRole("textbox", { name: "Ask a question" })).toHaveValue("");
    const calls = callsTo(fetchMock, "ask");
    expect(calls).toHaveLength(1);
    expect(requestJson(calls[0]?.[1])).toMatchObject({
      messages: [{ role: "user", parts: [{ type: "text", text: "How do I install it?" }] }],
    });
  });

  it("asks the initial question once in StrictMode", async () => {
    const fetchMock = fakeApi(answerParts("Install the gem [1].", [agentPage]));
    const client = createRelevanAskClient({ ...location, fetch: fetchMock });
    const screen = await render(
      <StrictMode>
        <AskAi client={client} initialQuestion="Install?" />
      </StrictMode>,
    );

    await expect
      .element(screen.getByRole("link", { name: "Source 1: Install the agent" }))
      .toBeVisible();
    expect(screen.getByText("Install?").elements()).toHaveLength(1);

    // A second ask of the initial question would be the next request.
    await ask(screen, "Config?");
    await vi.waitFor(() => {
      expect(callsTo(fetchMock, "ask")).toHaveLength(2);
    });
    const followUp = askBody(callsTo(fetchMock, "ask")[1]?.[1]).messages;
    expect(followUp).toHaveLength(3);
    expect(followUp).toMatchObject([
      { role: "user", parts: [{ type: "text", text: "Install?" }] },
      { role: "assistant" },
      { role: "user", parts: [{ type: "text", text: "Config?" }] },
    ]);
  });

  it("asks nothing for a blank initial question", async () => {
    const fetchMock = fakeApi(answerParts("Unused.", []));
    const client = createRelevanAskClient({ ...location, fetch: fetchMock });
    const screen = await render(<AskAi client={client} initialQuestion="   " />);

    await expect.element(screen.getByRole("button", { name: "Ask" })).toBeDisabled();
    await ask(screen, "Real?");
    await vi.waitFor(() => {
      expect(callsTo(fetchMock, "ask")).toHaveLength(1);
    });
    expect(askBody(callsTo(fetchMock, "ask")[0]?.[1]).messages).toMatchObject([
      { role: "user", parts: [{ type: "text", text: "Real?" }] },
    ]);
    expect(askBody(callsTo(fetchMock, "ask")[0]?.[1]).messages).toHaveLength(1);
  });

  it("does not ask again after a reload, and asks a new question in the conversation of the tab", async () => {
    const fetchMock = fakeApi(answerParts("Yes [1].", [agentPage]));
    const client = createRelevanAskClient({ ...location, fetch: fetchMock });
    const first = await render(<AskAi client={client} initialQuestion="Agent?" />);
    await expect
      .element(first.getByRole("link", { name: "Source 1: Install the agent" }))
      .toBeVisible();
    await first.unmount();

    const reloaded = await render(<AskAi client={client} initialQuestion="Agent?" />);
    await expect.element(reloaded.getByText("Agent?")).toBeVisible();
    await expect
      .element(reloaded.getByRole("link", { name: "Source 1: Install the agent" }))
      .toBeVisible();
    expect(reloaded.getByText("Agent?").elements()).toHaveLength(1);
    await reloaded.unmount();

    const next = await render(<AskAi client={client} initialQuestion="And the config?" />);
    // A second ask of "Agent?" after the reload would be the next request.
    await vi.waitFor(() => {
      expect(callsTo(fetchMock, "ask")).toHaveLength(2);
    });
    const firstBody = askBody(callsTo(fetchMock, "ask")[0]?.[1]);
    expect(askBody(callsTo(fetchMock, "ask")[1]?.[1])).toMatchObject({
      id: firstBody.id,
      messages: [
        { role: "user", parts: [{ type: "text", text: "Agent?" }] },
        { role: "assistant", parts: [{ type: "text", text: "Yes [1]." }] },
        { role: "user", parts: [{ type: "text", text: "And the config?" }] },
      ],
    });
    await expect.element(next.getByText("Agent?")).toBeVisible();
  });

  it("lets the reader ask a follow-up after the initial question", async () => {
    const fetchMock = fakeApi(answerParts("Yes [1].", [agentPage]));
    const client = createRelevanAskClient({ ...location, fetch: fetchMock });
    const screen = await render(<AskAi client={client} initialQuestion="Agent?" />);
    await expect
      .element(screen.getByRole("link", { name: "Source 1: Install the agent" }))
      .toBeVisible();

    await ask(screen, "Config?");

    await vi.waitFor(() => {
      expect(callsTo(fetchMock, "ask")).toHaveLength(2);
    });
    expect(askBody(callsTo(fetchMock, "ask")[1]?.[1]).messages).toHaveLength(3);
  });
});
