# @relevan-dev/langchain

A [Relevan](https://relevan.dev) retriever and agent tools for [LangChain JS](https://js.langchain.com) and LangGraph. Feedback is on by default: Relevan learns which results your chain or agent cited, and which conversations ended in an outcome.

- `retriever()`: a `BaseRetriever`. Each Document carries the `query_id` of its search and its `position` in `metadata`, with the same keys as the Python retriever of [`langchain-relevan`](https://github.com/relevan-dev/langchain-relevan).
- `tools()`: `relevan_search`, a tool that searches the index, and `relevan_feedback`, a tool that lets the model judge each search once.
- `handler` and `withFeedback()`: a callback handler that sends a judgment for each result that the answer cites.
- `reportConversion()` and `reportClick()`: one line each, from your server code.

It needs `@langchain/core` 1 and Node 24. It is built on `@relevan-dev/client/server`, and it runs only on a server: it holds a secret API key.

## Quickstart

1. Install the package:

   ```sh
   npm install @relevan-dev/langchain @langchain/core
   ```

2. Set the environment of the server. The key is a read or write API key from the Relevan console.

   ```sh
   RELEVAN_API_KEY=relevan_read_...
   RELEVAN_ORG=acme
   RELEVAN_INDEX=docs
   # RELEVAN_API_URL=https://api.relevan.dev   (the default)
   ```

3. Give the tools to an agent, and wrap it with `withFeedback`:

   ```ts
   import { createRelevanLangChain } from "@relevan-dev/langchain";
   import { createAgent } from "langchain";

   const relevan = createRelevanLangChain();

   const agent = relevan.withFeedback(
     createAgent({
       model: "anthropic:claude-sonnet-5-5",
       tools: relevan.tools(),
       systemPrompt:
         "Answer from the documentation. Search it first. Cite each result that you use: link its url, or write its id in brackets. Judge each search once with relevan_feedback.",
     }),
   );

   const state = await agent.invoke(
     { messages: [{ role: "user", content: question }] },
     { configurable: { thread_id: chatId } },
   );
   ```

4. Report the outcome that the product exists for, where it happens. One line, such as in a "this solved my problem" route, a checkout, or a signup:

   ```ts
   await relevan.reportConversion({ label: "resolved", sessionId: chatId });
   ```

That is all the feedback code.

### A retrieval chain

```ts
const chain = relevan.withFeedback(
  RunnableSequence.from([
    {
      sources: relevan.retriever({ k: 5 }).pipe(formatSources),
      question: new RunnablePassthrough(),
    },
    prompt, // asks the model to cite each source by its url or its [id]
    model,
    new StringOutputParser(),
  ]),
);
const answer = await chain.invoke(question, { configurable: { thread_id: chatId } });
```

The retriever also works on its own: `new RelevanRetriever({ index: "docs", k: 5 })`.

## How feedback works

Each step sends a different feedback event to `POST /v1/{org}/indexes/{index}/feedback`, with the `X-Relevan-Integration: langchain-js/<version>` header:

| What happens                                   | Who sends it                                         | Event                                     |
| ---------------------------------------------- | ---------------------------------------------------- | ----------------------------------------- |
| The answer cites a search result               | `handler` (attached by `withFeedback`), with no code | `llm_judgment`, grade 2, with its queryId |
| The model decides whether a search helped      | The model, with the `relevan_feedback` tool          | `search_judgment`, once for each queryId  |
| A person clicks a result, such as a cited link | `reportClick()` in your route                        | `click`, with its queryId and position    |
| The conversation ends in an outcome            | `reportConversion()`                                 | `conversion`, with a label                |
| Your code grades a whole search, as in an eval | `reportSearchJudgment()`                             | `search_judgment`                         |

An `llm_judgment` and a `search_judgment` are an agent's guesses, so Relevan weighs them less than a click of a person. An agent's pick is never a click: send `reportClick()` only for a real person. A conversion is the strongest signal. Send it.

**Citations.** The search tool tells the model to cite each result that it uses: to link its `url`, or to write its id in brackets, such as `[doc-12]`. When the root run ends, the handler reads the text that the models of the run wrote, and a result counts as cited when the text holds its absolute URL (with or without `https://`) or its id as a whole token in brackets, such as `[doc-12]` or `[doc-12, doc-14]`. A relative link such as `/pricing` never counts. With numeric ids, `[2]` cites the id `2` only when the second result has the id `2` too: otherwise the model may have numbered its sources, and `[2]` cites nothing. Tool results and the prompt never count. A result that several searches returned counts once, for the last of them. An answer that cites nothing sends no `llm_judgment`.

**Attach the handler at the root.** A LangChain retriever or tool cannot see the end of the chain that calls it, so the handler must be in the callbacks of the outermost run: `relevan.withFeedback(chainOrAgent)`, or `{ callbacks: [relevan.handler] }` in `invoke` or `stream`. One handler serves any number of runs at once, and keeps them apart. It awaits its requests before `invoke` returns, so serverless code loses no feedback.

**The queryId.** Each Document of the retriever has `metadata.query_id`, `metadata.position` (0-based), and `metadata.id`. The search tool gives the model `{ index, queryId, totalHits, results: [{ id, position, url?, title?, content }] }`, and the Documents in the `artifact` of its ToolMessage. The queryId is an opaque string: pass it back exactly as it came.

**Sessions.** The session of a search is the `sessionId` that you pass, else the `thread_id` of the LangGraph config, else a new one from Relevan. Every search and feedback event of the session carries it, so a conversion with only the `sessionId` ties to the conversation.

**Where a click or a conversion finds its search.** Pass the `document` that the person picked, or an `objectId`. `reportConversion()` and `reportClick()` find the search in this order:

1. The `queryId` and `position` that you pass, or those of the `document`.
2. The `documents` that you pass: Documents of the retriever, ToolMessages of the search tool, or the `messages` of an agent state.
3. The recent searches of the `sessionId` in this server process, for 30 minutes.

Without an object, the conversion ties to the session, or to the `customerId`.

```ts
// app/api/relevan-click/route.ts
export async function POST(request: Request) {
  const { queryId, objectId, position, chatId } = await request.json();
  await relevan.reportClick({ queryId, objectId, position, sessionId: chatId });
  return new Response(null, { status: 204 });
}
```

`reportConversion()`, `reportClick()`, `reportSearchJudgment()`, and the handler never throw: lost feedback must not break a chat or a checkout. They log a warning, and the reports resolve to `false`.

## Options

`createRelevanLangChain(options)` and `new RelevanRetriever(options)`:

| Option                            | Default                                                                                   | What it does                                                                                                  |
| --------------------------------- | ----------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| `index`                           | `RELEVAN_INDEX`                                                                           | The index to search.                                                                                          |
| `apiKey`, `orgSlug`, `apiBaseUrl` | `RELEVAN_API_KEY`, `RELEVAN_ORG`, `RELEVAN_API_URL`                                       | How to reach Relevan. The client is made on the first call.                                                   |
| `client`                          |                                                                                           | A client of `@relevan-dev/client/server`, instead of the three options above.                                 |
| `k`                               | `4`                                                                                       | The number of documents of a search, from 1 to 100. The model can ask the tool for fewer.                     |
| `filters`, `partition`            |                                                                                           | Applied to every search. The model cannot change them. Use them for the tenant or the language of the reader. |
| `contentFields`                   | the title field, then every field                                                         | The fields in `pageContent`, as `field: value` lines.                                                         |
| `urlField`, `titleField`          | `url`, `link`, `href`, `permalink`, `path`; the title field of the index, `title`, `name` | The fields of the link and the title of a result.                                                             |
| `source`                          | `production`                                                                              | `eval` marks every event of a test run.                                                                       |

`retriever(fields)` and `tools(options)` take `sessionId`, `customerId`, `k`, `filters`, `partition`, and the field options of one request. `tools()` also takes `description`. `customerId` is a stable id of the signed-in user; Relevan stores only its hash.

## Example

[`examples/langchain-agent`](../../examples/langchain-agent) runs an agent and a retrieval chain against a real index.

## License

[Apache-2.0](LICENSE)
