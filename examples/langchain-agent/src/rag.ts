// A retrieval chain over Relevan. The answer cites its sources, and the
// feedback handler reports the cited documents.
//
//   RELEVAN_API_KEY=... RELEVAN_ORG=acme RELEVAN_INDEX=docs ANTHROPIC_API_KEY=... \
//     pnpm --filter example-langchain-agent rag "How do I rotate an API key?"

import type { DocumentInterface } from "@langchain/core/documents";

import { StringOutputParser } from "@langchain/core/output_parsers";
import { ChatPromptTemplate } from "@langchain/core/prompts";
import { RunnablePassthrough, RunnableSequence } from "@langchain/core/runnables";

import { model, question, relevan } from "./config.ts";

const sessionId = crypto.randomUUID();

function sources(documents: DocumentInterface[]): string {
  return documents
    .map((document) => `Source [${String(document.metadata["id"])}]\n${document.pageContent}`)
    .join("\n\n");
}

const prompt = ChatPromptTemplate.fromTemplate(
  "Answer the question from the sources. Cite each source that you use: link its url, or copy its id in brackets exactly as written.\n\n{sources}\n\nQuestion: {question}",
);

const chain = relevan.withFeedback(
  RunnableSequence.from([
    {
      sources: relevan.retriever({ sessionId, k: 5 }).pipe(sources),
      question: new RunnablePassthrough(),
    },
    prompt,
    model,
    new StringOutputParser(),
  ]),
);

console.log(await chain.invoke(question()));
