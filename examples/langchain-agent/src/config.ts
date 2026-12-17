// The settings that both scripts share, from the environment.

import { ChatAnthropic } from "@langchain/anthropic";
import { createRelevanLangChain } from "@relevan-dev/langchain";

/** The model. Set ANTHROPIC_API_KEY. */
export const model = new ChatAnthropic({
  model: process.env["ANTHROPIC_MODEL"] ?? "claude-haiku-5-5",
});

/**
 * Relevan from RELEVAN_API_KEY, RELEVAN_ORG, RELEVAN_INDEX, and optionally
 * RELEVAN_API_URL. RELEVAN_SOURCE=eval marks the feedback of a test run.
 */
export const relevan = createRelevanLangChain({
  ...(process.env["RELEVAN_SOURCE"] === "eval" ? { source: "eval" } : {}),
});

/** The question from the command line. */
export function question(): string {
  const words = process.argv.slice(2).join(" ");
  return words === "" ? "How do I send feedback to Relevan?" : words;
}
