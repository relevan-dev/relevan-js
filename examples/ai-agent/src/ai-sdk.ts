// An agent on the Vercel AI SDK that searches Relevan. The feedback needs no
// code of its own: `onEnd` reports the cited results, and the model judges its
// searches. One line reports the conversion.
//
//   RELEVAN_API_KEY=... RELEVAN_ORG=acme RELEVAN_INDEX=docs ANTHROPIC_API_KEY=... \
//     pnpm --filter example-ai-agent ai-sdk "How do I rotate an API key?"

import { generateText, isStepCount } from "ai";

import { instructions, model, question, relevan } from "./config.ts";

// The id of the conversation. Every search and every feedback event carry it.
const sessionId = crypto.randomUUID();

const result = await generateText({
  model,
  instructions,
  prompt: question(),
  tools: relevan.tools({ sessionId }),
  stopWhen: isStepCount(6),
  onEnd: relevan.onEnd,
});

console.log(result.text);

// The outcome of the conversation, such as a solved ticket. In an app, call it
// where the outcome happens: a checkout, a signup, or a "this solved it" button.
const reported = await relevan.reportConversion({
  label: "question_answered",
  sessionId,
  messages: result.responseMessages,
});
console.log(`\nThe conversion was ${reported ? "reported" : "not reported"}.`);
