import { createRelevanCollector } from "@relevan-dev/client";
import { beforeEach, describe, expect, it } from "vitest";
import { render } from "vitest-browser-react";
import { userEvent } from "vitest/browser";

import { AskYourAgent } from "./ask-your-agent-button.js";
import { buildAgentLink, buildAgentPrompt } from "./ask-your-agent.js";

const location = {
  apiBaseUrl: "https://api.example.test",
  orgSlug: "acme",
  indexName: "docs",
};

const ONLY_PERPLEXITY = ["perplexity"] as const;

describe(AskYourAgent, () => {
  beforeEach(() => {
    sessionStorage.clear();
  });

  it("opens a menu with a new-tab link to each assistant with the prompt filled in", async () => {
    const screen = await render(
      <AskYourAgent {...location} question="rate limits" siteName="Acme Docs" />,
    );
    const prompt = buildAgentPrompt({
      ...location,
      question: "rate limits",
      siteName: "Acme Docs",
    });

    await screen.getByRole("button", { name: "Ask your AI" }).click();

    const claude = screen.getByRole("link", { name: "Claude" });
    await expect.element(claude).toHaveAttribute("href", buildAgentLink("claude", prompt));
    await expect.element(claude).toHaveAttribute("target", "_blank");
    await expect.element(claude).toHaveAttribute("rel", "noopener noreferrer");
    await expect
      .element(screen.getByRole("link", { name: "ChatGPT" }))
      .toHaveAttribute("href", buildAgentLink("chatgpt", prompt));
    await expect
      .element(screen.getByRole("link", { name: "Perplexity" }))
      .toHaveAttribute("href", buildAgentLink("perplexity", prompt));
  });

  it("shows the MCP server URL first, behind Connect with MCP", async () => {
    const screen = await render(<AskYourAgent {...location} question="rate limits" />);

    await screen.getByRole("button", { name: "Ask your AI" }).click();
    await screen.getByRole("button", { name: "Connect with MCP" }).click();

    await expect
      .element(screen.getByRole("textbox", { name: "MCP server URL" }))
      .toHaveValue("https://api.example.test/v1/public/acme/indexes/docs/mcp");
    await expect
      .element(screen.getByRole("textbox", { name: "Claude Code command" }))
      .toHaveValue(
        "claude mcp add --transport http docs https://api.example.test/v1/public/acme/indexes/docs/mcp",
      );
  });

  it("puts the session of the reader in the search URL", async () => {
    const screen = await render(
      <AskYourAgent {...location} question="rate limits" sessionId="session-9" />,
    );
    const prompt = buildAgentPrompt({
      ...location,
      question: "rate limits",
      sessionId: "session-9",
    });

    await screen.getByRole("button", { name: "Ask your AI" }).click();

    await expect
      .element(screen.getByRole("link", { name: "Claude" }))
      .toHaveAttribute("href", buildAgentLink("claude", prompt));
    expect(prompt).toContain("agent/search?query=rate%20limits&session=session-9");
  });

  it("puts the session of the collector in the search URL, so the agent search joins it", async () => {
    sessionStorage.setItem("relevan:session", "tab-session");
    const collector = createRelevanCollector({ ...location, publishableKey: "relevan_pub_test" });
    const { session_id: sessionId } = collector.getIds();
    const screen = await render(
      <AskYourAgent {...location} question="rate limits" collector={collector} />,
    );

    await screen.getByRole("button", { name: "Ask your AI" }).click();

    expect(sessionId).toBeDefined();
    await expect
      .element(screen.getByRole("link", { name: "Claude" }))
      .toHaveAttribute(
        "href",
        buildAgentLink(
          "claude",
          buildAgentPrompt({ ...location, question: "rate limits", sessionId: String(sessionId) }),
        ),
      );
    collector.stop();
  });

  it("shows only the chosen assistants", async () => {
    const screen = await render(
      <AskYourAgent {...location} question="rate limits" providers={ONLY_PERPLEXITY} />,
    );

    await screen.getByRole("button", { name: "Ask your AI" }).click();

    await expect.element(screen.getByRole("link", { name: "Perplexity" })).toBeVisible();
    expect(screen.getByRole("link").all()).toHaveLength(1);
  });

  it("closes the menu on Escape", async () => {
    const screen = await render(<AskYourAgent {...location} question="rate limits" />);
    const button = screen.getByRole("button", { name: "Ask your AI" });
    await button.click();
    await expect.element(screen.getByRole("link", { name: "Claude" })).toBeVisible();

    await userEvent.keyboard("{Escape}");

    await expect.element(screen.getByRole("link", { name: "Claude" })).not.toBeInTheDocument();
    await expect.element(button).toHaveAttribute("aria-expanded", "false");
  });

  it("is off while the question is empty", async () => {
    const screen = await render(<AskYourAgent {...location} question="  " />);

    await expect.element(screen.getByRole("button", { name: "Ask your AI" })).toBeDisabled();
  });
});
