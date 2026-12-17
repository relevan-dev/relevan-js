// A LangChain agent that searches Relevan. The feedback handler reports the
// results that the answer cites, and the model judges its searches. One line
// reports the conversion.
//
//   RELEVAN_API_KEY=... RELEVAN_ORG=acme RELEVAN_INDEX=docs ANTHROPIC_API_KEY=... \
//     pnpm --filter example-langchain-agent agent "How do I rotate an API key?"

import { createAgent } from "langchain";

import { model, question, relevan } from "./config.ts";

const agent = relevan.withFeedback(
  createAgent({
    model,
    tools: relevan.tools(),
    systemPrompt:
      "Answer the question from the documentation. Search it with relevan_search first. Cite each result that you use: link its url, or write its id in brackets. After you answer, judge each search once with relevan_feedback.",
  }),
);

// The id of the conversation. Every search and every feedback event carry it.
const threadId = crypto.randomUUID();

const state = await agent.invoke(
  { messages: [{ role: "user", content: question() }] },
  { configurable: { thread_id: threadId } },
);

console.log(state.messages.at(-1)?.text);

// The outcome of the conversation, such as a solved ticket. In an app, call it
// where the outcome happens: a checkout, a signup, or a "this solved it" button.
const reported = await relevan.reportConversion({
  label: "question_answered",
  sessionId: threadId,
});
console.log(`\nThe conversion was ${reported ? "reported" : "not reported"}.`);
