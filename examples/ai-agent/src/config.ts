// The settings that both scripts share, from the environment.

import { anthropic } from "@ai-sdk/anthropic";
import { createRelevanAI } from "@relevan-dev/ai";

/** The model of the agent. Set ANTHROPIC_API_KEY. */
export const model = anthropic(process.env["ANTHROPIC_MODEL"] ?? "claude-haiku-5-5");

/**
 * Relevan from RELEVAN_API_KEY, RELEVAN_ORG, RELEVAN_INDEX, and optionally
 * RELEVAN_API_URL. RELEVAN_SOURCE=eval marks the feedback of a test run.
 */
export const relevan = createRelevanAI({
  ...(process.env["RELEVAN_SOURCE"] === "eval" ? { source: "eval" } : {}),
});

export const instructions =
  "Answer the question from the documentation. Search it with relevanSearch first. Cite each result that you use: link its url, or write its id in brackets. After you answer, judge each search once with relevanFeedback.";

/** The question from the command line. */
export function question(): string {
  const words = process.argv.slice(2).join(" ");
  return words === "" ? "How do I send feedback to Relevan?" : words;
}
