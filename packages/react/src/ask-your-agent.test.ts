import { describe, expect, it } from "vitest";

import {
  AGENT_PROVIDERS,
  MAX_AGENT_PROMPT_LENGTH,
  MAX_AGENT_QUESTION_LENGTH,
  buildAgentLink,
  buildAgentPrompt,
  buildAgentUrls,
} from "./ask-your-agent.js";

const location = {
  apiBaseUrl: "https://api.example.test/",
  orgSlug: "acme",
  indexName: "docs",
};

describe(buildAgentUrls, () => {
  it("builds the agent.md URL and the encoded search URL", () => {
    expect(buildAgentUrls({ ...location, question: " how do I rotate a key? " })).toEqual({
      agentMdUrl: "https://api.example.test/v1/public/acme/indexes/docs/agent.md",
      searchUrl:
        "https://api.example.test/v1/public/acme/indexes/docs/agent/search?query=how%20do%20I%20rotate%20a%20key%3F",
      mcpUrl: "https://api.example.test/v1/public/acme/indexes/docs/mcp",
    });
  });

  it("adds the session of the reader to the search URL", () => {
    expect(buildAgentUrls({ ...location, question: "keys", sessionId: "s 1" }).searchUrl).toBe(
      "https://api.example.test/v1/public/acme/indexes/docs/agent/search?query=keys&session=s%201",
    );
  });
});

describe(buildAgentPrompt, () => {
  it("holds the question, the MCP URL, the agent.md URL, and the search URL verbatim", () => {
    const prompt = buildAgentPrompt({
      ...location,
      question: "rate limits",
      siteName: "Acme Docs",
    });
    const { agentMdUrl, searchUrl, mcpUrl } = buildAgentUrls({
      ...location,
      question: "rate limits",
    });

    expect(prompt).toContain("Acme Docs: rate limits");
    expect(prompt).toContain(`If you have the MCP connector ${mcpUrl}, use its search tool.`);
    expect(prompt).toContain(`fetch this exact URL: ${searchUrl}\n`);
    expect(prompt).toContain(agentMdUrl);
  });

  it("asks for no feedback", () => {
    const prompt = buildAgentPrompt({ ...location, question: "rate limits" });

    expect(prompt).not.toMatch(/feedback|helpful|rate the/i);
  });

  it("holds no key", () => {
    const prompt = buildAgentPrompt({ ...location, question: "rate limits" });

    expect(prompt).not.toMatch(/relevan_pub_|key=|api_key/i);
  });

  it("cuts a long question and keeps the prompt under the limit with a full search URL", () => {
    const question = "é🙂".repeat(600);
    const prompt = buildAgentPrompt({ ...location, question });
    const searchUrl = prompt.split("\n").find((line) => line.startsWith("If not, fetch "));

    expect(prompt.length).toBeLessThanOrEqual(MAX_AGENT_PROMPT_LENGTH);
    expect(searchUrl).toMatch(/\/agent\/search\?query=(%C3%A9|%F0%9F%99%82)+$/);
  });

  it("cuts the question to the length that the agent search takes", () => {
    const prompt = buildAgentPrompt({ ...location, question: "a".repeat(600) });
    const searchUrl = prompt.split("\n").find((line) => line.startsWith("If not, fetch ")) ?? "";

    expect(new URL(searchUrl.split(" ").at(-1) ?? "").searchParams.get("query")).toHaveLength(
      MAX_AGENT_QUESTION_LENGTH,
    );
  });

  it("cuts only as much of the question as the prompt limit needs", () => {
    const prompt = buildAgentPrompt({ ...location, question: "é".repeat(600) });

    expect(prompt.length).toBeLessThanOrEqual(MAX_AGENT_PROMPT_LENGTH);
    expect(prompt.length).toBeGreaterThan(MAX_AGENT_PROMPT_LENGTH - 20);
  });
});

describe(buildAgentLink, () => {
  const prompt = "a & b?";

  it("builds the Claude link", () => {
    expect(buildAgentLink("claude", prompt)).toBe("https://claude.ai/new?q=a%20%26%20b%3F");
  });

  it("builds the ChatGPT link", () => {
    expect(buildAgentLink("chatgpt", prompt)).toBe("https://chatgpt.com/?q=a%20%26%20b%3F");
  });

  it("builds the Perplexity link", () => {
    expect(buildAgentLink("perplexity", prompt)).toBe(
      "https://www.perplexity.ai/search?q=a%20%26%20b%3F",
    );
  });

  it("supports each provider of AGENT_PROVIDERS", () => {
    expect(AGENT_PROVIDERS.map((provider) => provider.id)).toEqual([
      "claude",
      "chatgpt",
      "perplexity",
    ]);
  });
});
