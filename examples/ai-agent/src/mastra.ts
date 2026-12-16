// The same tools and feedback in a Mastra agent. Mastra runs AI SDK tools as
// they are, and `onEnd` reads the result of its `onFinish`.
//
//   RELEVAN_API_KEY=... RELEVAN_ORG=acme RELEVAN_INDEX=docs ANTHROPIC_API_KEY=... \
//     pnpm --filter example-ai-agent mastra "How do I rotate an API key?"

import { Agent, type ToolsInput } from "@mastra/core/agent";
import { RequestContext } from "@mastra/core/request-context";

import { instructions, model, question, relevan } from "./config.ts";

const agent = new Agent({
  id: "docs-agent",
  name: "Docs agent",
  instructions,
  model,
  // The tools of each request, so each conversation keeps its own session.
  tools: ({ requestContext }) => {
    const sessionId = requestContext.get("sessionId");
    const tools = relevan.tools(typeof sessionId === "string" ? { sessionId } : {});
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Mastra 1.88 types its tools as AI SDK 4 to 6 tools, and runs AI SDK 7 tools as they are
    return tools as ToolsInput;
  },
});

// The id of the conversation. Every search and every feedback event carry it.
const sessionId = crypto.randomUUID();
const requestContext = new RequestContext([["sessionId", sessionId]]);

const result = await agent.generate(question(), {
  maxSteps: 6,
  requestContext,
  onFinish: relevan.onEnd,
});
console.log(result.text);

// The outcome of the conversation. The session finds the searches of the agent.
const reported = await relevan.reportConversion({ label: "question_answered", sessionId });
console.log(`\nThe conversion was ${reported ? "reported" : "not reported"}.`);
