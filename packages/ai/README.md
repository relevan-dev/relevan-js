# @relevan-dev/ai

[Relevan](https://relevan.dev) search tools for the [Vercel AI SDK](https://ai-sdk.dev). The same tools work in [Mastra](https://mastra.ai) agents. Feedback is on by default: Relevan learns which results your agent used, and which conversations ended in an outcome.

- `relevanSearch`: a tool that searches an index. Its output keeps the `queryId` of the search with the results.
- `relevanFeedback`: a tool that lets the model judge each search once.
- `onEnd`: a callback for the end of a generation. For each search result that the answer cites, it sends a judgment.
- `reportConversion()` and `reportClick()`: one line each, from your server code.

It needs the AI SDK 7 and Node 24. It is built on `@relevan-dev/client/server`, and it runs only on a server: it holds a secret API key.

## Quickstart

1. Install the package:

   ```sh
   npm install @relevan-dev/ai ai
   ```

2. Set the environment of the server. The key is a read or write API key from the Relevan console.

   ```sh
   RELEVAN_API_KEY=relevan_read_...
   RELEVAN_ORG=acme
   RELEVAN_INDEX=docs
   # RELEVAN_API_URL=https://api.relevan.dev   (the default)
   ```

3. Give the tools and the callback to the model. In a Next.js route handler for `useChat`:

   ```ts
   // app/api/chat/route.ts
   import { createRelevanAI } from "@relevan-dev/ai";
   import { convertToModelMessages, isStepCount, streamText, type UIMessage } from "ai";

   const relevan = createRelevanAI();

   export async function POST(request: Request) {
     const { id, messages }: { id: string; messages: UIMessage[] } = await request.json();
     const result = streamText({
       model: "anthropic/claude-sonnet-5-5",
       instructions:
         "Answer from the documentation. Search it first. Cite each result that you use. Judge each search once with relevanFeedback.",
       messages: await convertToModelMessages(messages),
       tools: relevan.tools({ sessionId: id }),
       stopWhen: isStepCount(6),
       onEnd: relevan.onEnd,
     });
     return result.toUIMessageStreamResponse();
   }
   ```

4. Report the outcome that the product exists for, where it happens. One line, such as in a "this solved my problem" route, a checkout, or a signup:

   ```ts
   await relevan.reportConversion({ label: "resolved", sessionId: chatId });
   ```

That is all the feedback code. `generateText` and `ToolLoopAgent` take the same `tools` and `onEnd`.

## How feedback works

Each step sends a different feedback event to `POST /v1/{org}/indexes/{index}/feedback`, with the `X-Relevan-Integration: ai/<version>` header:

| What happens                                               | Who sends it                                                  | Event                                     |
| ---------------------------------------------------------- | ------------------------------------------------------------- | ----------------------------------------- |
| The answer cites a search result                           | `onEnd`, with no code in the app                              | `llm_judgment`, grade 2, with its queryId |
| The model decides whether a search helped                  | The model, with the `relevanFeedback` tool                    | `search_judgment`, once for each queryId  |
| A person clicks a result in the chat, such as a cited link | `reportClick()` in your route                                 | `click`, with its queryId and position    |
| The conversation ends in an outcome                        | `reportConversion()`, or a tool wrapped in `withConversion()` | `conversion`, with a label                |

An `llm_judgment` and a `search_judgment` are an agent's guesses, so Relevan weighs them less than a click of a person. A conversion is the strongest signal. Send it.

**Citations.** The search tool tells the model to cite each result that it uses: to link its `url`, or to write its id in brackets, such as `[doc-12]`. A result counts as cited when the answer holds its URL, its id as a whole token in brackets, such as `[doc-12]` or `[doc-12, doc-14]`, or a source part with its URL. Only an absolute URL with a host counts, so a relative link such as `/pricing` never does. With numeric ids, `[2]` cites the id `2` only when the second result has the id `2` too: otherwise the model may have numbered its sources, and `[2]` cites nothing. A result that several searches returned counts once, for the last of them. To find the cited results yourself, call `citedResults(result)`.

**The queryId.** Each output of `relevanSearch` is `{ index, queryId, totalHits, results: [{ id, position, url?, title?, document, highlights? }] }`. The model sees the queryId, and so does your UI: it is in the tool part of each UI message.

**Sessions.** Pass the chat id as `sessionId` to `tools()`. Every search and every feedback event of the chat carries it, so a conversion with only the `sessionId` ties to the chat. Without it, the first search starts a Relevan session, and the later searches of the request continue it.

**Where a conversion finds its search.** With an `objectId`, such as the product that was bought, `reportConversion()` finds the last search that returned it, in this order:

1. The `queryId` and `position` that you pass.
2. The `messages` that you pass: model messages, such as `result.responseMessages`, or the UI messages of `useChat`.
3. The recent searches of the `sessionId` in this server process, for 30 minutes.

Without an `objectId`, the conversion ties to the session, or to the `customerId`.

### Conversions from a tool

When the agent itself completes the outcome, such as an order, wrap that tool. Each call that does not throw reports a conversion, tied to the search that returned the object:

```ts
const tools = {
  ...relevan.tools({ sessionId: id }),
  placeOrder: relevan.withConversion(placeOrderTool, {
    label: "purchase",
    sessionId: id,
    objectId: (input) => input.productId,
    when: (output) => output.ok,
  }),
};
```

### Clicks on cited links

Render the links of the cited results from the `relevanSearch` tool part, and post the click to a route of your app:

```ts
// app/api/relevan-click/route.ts
export async function POST(request: Request) {
  const { queryId, objectId, position, chatId } = await request.json();
  await relevan.reportClick({ queryId, objectId, position, sessionId: chatId });
  return new Response(null, { status: 204 });
}
```

With `@relevan-dev/next`, its route handler at `/api/relevan/click` does the same.

`reportConversion()`, `reportClick()`, and `onEnd` never throw: lost feedback must not break a chat or a checkout. They log a warning, and the first two resolve to `false`.

## Mastra

Mastra runs AI SDK tools as they are. Pass the tools to the agent, and `onEnd` as the `onFinish` of a call:

```ts
import { Agent, type ToolsInput } from "@mastra/core/agent";
import { RequestContext } from "@mastra/core/request-context";
import { createRelevanAI } from "@relevan-dev/ai";

const relevan = createRelevanAI();

const agent = new Agent({
  id: "docs-agent",
  name: "Docs agent",
  instructions: "Answer from the documentation. Cite each result that you use.",
  model: "anthropic/claude-sonnet-5-5",
  tools: ({ requestContext }) =>
    relevan.tools({ sessionId: String(requestContext.get("sessionId")) }) as ToolsInput,
});

const requestContext = new RequestContext([["sessionId", chatId]]);
const result = await agent.generate(question, { requestContext, onFinish: relevan.onEnd });
await relevan.reportConversion({ label: "resolved", sessionId: chatId });
```

Mastra 1.88 types the tools of an agent as AI SDK 4, 5, and 6 tools, so an AI SDK 7 tool needs the `as ToolsInput` cast. It runs them as they are. Mastra passes a tool no tool results of the current call, so `withConversion()` finds the search through the session.

## Options

`createRelevanAI(options)`:

| Option                            | Default                                                     | What it does                                                                                                  |
| --------------------------------- | ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| `index`                           | `RELEVAN_INDEX`                                             | The index to search.                                                                                          |
| `apiKey`, `orgSlug`, `apiBaseUrl` | `RELEVAN_API_KEY`, `RELEVAN_ORG`, `RELEVAN_API_URL`         | How to reach Relevan. The client is made on the first call.                                                   |
| `client`                          |                                                             | A client of `@relevan-dev/client/server`, instead of the three options above.                                 |
| `size`                            | `5`                                                         | The number of results of a search, at most 50. The model can ask for fewer.                                   |
| `filters`, `partition`            |                                                             | Applied to every search. The model cannot change them. Use them for the tenant or the language of the reader. |
| `fields`                          | every field                                                 | The document fields that the model sees.                                                                      |
| `urlField`, `titleField`          | `url`, `link`, `href`, `permalink`, `path`; `title`, `name` | The fields of the link and the title of a result.                                                             |
| `maxFieldLength`                  | `2000`                                                      | Longer text in a field is cut.                                                                                |
| `description`                     |                                                             | The description of the search tool, which tells the model when to search.                                     |
| `source`                          | `production`                                                | `eval` marks every event of a test run.                                                                       |

`tools({ sessionId, customerId })` takes the context of one request. Create the tools for each request. `customerId` is a stable id of the signed-in user; Relevan stores only its hash.

## Example

[`examples/ai-agent`](../../examples/ai-agent) runs the same agent on the AI SDK and on Mastra, against a real index.

## License

[Apache-2.0](LICENSE)
