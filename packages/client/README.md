# @relevan-dev/client

A small, browser-safe client for the public search routes of a Relevan index. It searches, records clicks, and collects behavior events with a publishable key, from a public web page with no server in between. It has no dependencies and runs in any framework.

For server code, the package also has `@relevan-dev/client/server`: a client for the private routes with a secret API key. See [The server client](#the-server-client).

For React components, a search hook, and the DocSearch adapter, use [`@relevan-dev/react`](https://github.com/relevan-dev/relevan-js/tree/main/packages/react), which is built on this package.

## Install

```sh
npm install @relevan-dev/client
```

The client calls only these routes of one index, under `{apiBaseUrl}/v1/public/{orgSlug}/indexes/{indexName}`:

| Route                 | Used by               |
| --------------------- | --------------------- |
| `POST /search`        | `client.search`       |
| `POST /filter-values` | `client.filterValues` |
| `POST /feedback`      | `client.trackClick`   |
| `POST /events`        | the collector         |

## The client

Create one client for each index, outside the render:

```ts
import { createRelevanClient } from "@relevan-dev/client";

const client = createRelevanClient({
  apiBaseUrl: "https://api.relevan.dev",
  orgSlug: "acme",
  indexName: "docs",
  publishableKey: "relevan_pub_...",
});
```

- `client.search(request)` posts to `POST /v1/public/{orgSlug}/indexes/{indexName}/search`. The request is the Relevan search request: `query`, `size`, `from`, `filters`, and `mode`. An error response rejects with a `RelevanError` that has `status` (403 for a blocked origin, 402 for a used-up quota, 429 for a rate limit) and `retryAfterSeconds`.
- `client.trackClick({ queryId, objectId, position })` posts a click to `POST .../feedback`. `position` is the 0-based index of the result in the response. It never rejects. A click that is not recorded goes to the `onClickError(error, event)` option of the client, or to `console.warn` without it: an error response as a `RelevanError` with `status`, a failed request as its fetch error, and a click with no `queryId` or a position that is not a 0-based integer as an `Error`, without a request.
- `client.filterValues({ query, fields, size, filters })` posts to `POST .../filter-values` and resolves to the values of each filterable field with their counts, such as the facet counts of a search UI. With `query`, the counts cover the documents that the same search returns. Leave out an empty query. Ask for the counts after the search response, not beside the search. The method is optional on the `RelevanClient` type, so call it as `client.filterValues?.(...)`.

Each request sends the `x-api-key` header and `X-Relevan-Integration: js/<version>`. A library on top of the client names itself with the `integration` option, as `@relevan-dev/react` does with `react/<version>`.

A search box uses two modes. `searchAsYouType(client, request, { mode, signal })` searches in `mode: "autocomplete"` when `mode` is not set. When the index answers with a 400 or a 503, because it has no autocomplete field or its rebuild is not done, it sends the search again in `mode: "search"`, and later calls with the same client use `search` at once. With `mode` set, it sends that mode and does not fall back. `isLongEnough(query, minQueryLength)` tells whether a typed query is long enough to search, and `DEFAULT_MIN_QUERY_LENGTH` is 2. Send a submitted query (Enter, a search button, "see all results") in `mode: "search"`. `@relevan-dev/react`, `@relevan-dev/vue`, `@relevan-dev/next`, and `@relevan-dev/widget` use these.

`createRelevanSearchClient` takes the same options, without `collector` and `collect`, and returns a client with `search`, `trackClick`, and `filterValues` only. It does not load the collector, so a script-tag bundle that does not collect behavior events stays small. `@relevan-dev/widget` uses it.

## The collector

The collector sends clicks, product views, add-to-cart events, and purchases to Relevan, tied to the search that led to them. It needs no React. A page starts it in one of three ways.

### The script tag

The package ships `dist/relevan-collector.js`, one file of about 9 KB (3.6 KB gzipped). Load it from jsDelivr, or copy it to your own host for a strict content security policy:

```html
<script
  src="https://cdn.jsdelivr.net/npm/@relevan-dev/client@0.1/dist/relevan-collector.js"
  data-relevan-key="relevan_pub_..."
  data-relevan-org="acme"
  data-relevan-index="shop"
  defer
></script>
```

The script reads `data-relevan-key`, `data-relevan-org`, and `data-relevan-index` from its own tag, and `data-relevan-api` when the API is not `https://api.relevan.dev`. It starts one collector and puts it on `window.relevan`:

```js
window.relevan.click({ objectId: "sku-1", queryId, position: 3 });
window.relevan.view({ objectId: "sku-1" });
```

In an A/B test against another search engine, `data-relevan-experiment-name` and `data-relevan-experiment-arm` tag every event of the page with the experiment, such as `algolia-ab` and `relevan`. The collector sends the tag only when the tag has both. The module and the client take the same tag as the `experiment` option: `createRelevanCollector({ ...location, experiment: { name, arm } })`.

A tag that lacks one of the three attributes logs an error and starts nothing. The script must load from a `<script src>` tag, not from a module or a script loader, because it reads `document.currentScript`.

### The client option

With `collect: true`, the client starts a collector for the same index and key. Its searches send the session id and record their results for attribution:

```ts
import { createRelevanClient } from "@relevan-dev/client";

const client = createRelevanClient({
  apiBaseUrl: "https://api.relevan.dev",
  orgSlug: "acme",
  indexName: "shop",
  publishableKey: "relevan_pub_...",
  collect: true,
});

client.collector?.view({ objectId: "sku-1" });
```

With `@relevan-dev/react`, pass the client to `useRelevanSearch` or `relevanDocSearchProps` as usual. Create the client once per page, outside the render, so the page has one collector.

### The module

A page can also start the collector itself, from the main entry or from `@relevan-dev/client/collector`, which loads only the collector:

```ts
import { createRelevanClient } from "@relevan-dev/client";
import { createRelevanCollector } from "@relevan-dev/client/collector";

const location = {
  apiBaseUrl: "https://api.relevan.dev",
  orgSlug: "acme",
  indexName: "shop",
  publishableKey: "relevan_pub_...",
};
const collector = createRelevanCollector(location);
const client = createRelevanClient({ ...location, collector });

collector.click({ objectId: "sku-1", queryId, position: 3 });
collector.view({ objectId: "sku-1" });
collector.addToCart({ objectId: "sku-1", quantity: 1, value: 59.9, currency: "EUR" });
collector.purchase({
  orderId: "order-10042",
  currency: "EUR",
  items: [{ objectId: "sku-1", quantity: 1, value: 59.9 }],
});
```

- `click(event)` and `view(event)` take `objectId`, and optionally `queryId` and the 0-based `position`. Without a `queryId`, the collector takes the search that showed the object in this session, less than 30 minutes ago. Searches through a client with the collector record their results for this.
- `addToCart(event)` takes the same fields, and optionally `quantity`, `value` (the price of the line), and `currency` (an ISO 4217 code, required with `value`).
- `purchase({ orderId, currency, items })` sends one event per line, each with the `orderId`. A line takes the fields of `addToCart`, and its `currency` defaults to the order's. A line with a `value` but no currency is sent without the `value`. A purchase that the server of the customer also reports with the same `orderId` counts once.
- The session id starts at the first page load. Every tab of the site shares it, and it ends after 30 minutes with no event. A client with the collector sends it as `sessionId`.
- Events go to `POST /v1/public/{orgSlug}/indexes/{indexName}/events` in UBI fields. The collector sends them at 20 events and after 5 seconds with a keepalive `fetch`, and keeps each batch until the server accepts it. A `429`, a `5xx`, or a network error leaves the batch for a retry with backoff, by this page or a later one. When the page hides, it sends with `sendBeacon`, and with `fetch` when `sendBeacon` refuses. Events older than 24 hours are dropped.
- `setConsent(true)`, from the consent banner of the site, creates a `client_id` that follows the browser across sessions for 13 months. Without it, the collector keeps no `client_id`, and a shopper is tracked only within a session. `setConsent(false)` stops all sends, drops the waiting events, and removes the `client_id`, the session id, and the stored searches, on every later page too, until `setConsent(true)`. Global Privacy Control (`navigator.globalPrivacyControl`) does the same, whatever `setConsent` says.
- `getIds()` returns `{ client_id, session_id }` in the names of the events route. Save them on the cart or order, and send them with the purchase from your server, so the purchase joins the session. `client_id` is there only with consent. Both are absent after `setConsent(false)` or with Global Privacy Control.
- `flush()` sends the waiting events now. `stop()` removes the page listeners.

## The server client

`@relevan-dev/client/server` calls the private routes of the indexes of one organization with a read or write API key (`relevan_read_...` or `relevan_write_...`). The key is a secret, so use the server client only in server code: a route handler, a server action, a server component, or a backend job. Feedback from the server is recorded as `production` feedback at full weight. Feedback from a page with a publishable key is recorded as `public` and counts for less, and a publishable key cannot send a conversion.

```ts
import { createRelevanServerClient } from "@relevan-dev/client/server";

const relevan = createRelevanServerClient({
  orgSlug: "acme",
  apiKey: process.env.RELEVAN_API_KEY!,
});

// 1. Search. Keep searchContext.queryId next to the results that you show.
const response = await relevan.search("docs", {
  query: "rate limits",
  size: 10,
  sessionId, // the sessionId of an earlier response, to continue the session
  customerId, // a stable id of the logged-in user, if any
});
const { queryId } = response.searchContext;

// 2. When the reader picks a result, report the click with its 0-based position.
await relevan.click("docs", { queryId, objectId: hit.id, position, sessionId });

// 3. When the reader converts, report the conversion.
await relevan.conversion("docs", { label: "signup", objectId: hit.id, queryId, sessionId });
```

Feedback is a required part of each Relevan integration: send a click for each picked result and a conversion for each closing event, such as a purchase, a signup, or a hire. The click is a weak signal and the conversion is the strong one, so send both. Frameworks with a server, such as Next.js through [`@relevan-dev/next`](https://github.com/relevan-dev/relevan-js/tree/main/packages/next), send them for you.

| Method                         | Route                                              |
| ------------------------------ | -------------------------------------------------- |
| `search(index, request)`       | `POST /v1/{orgSlug}/indexes/{index}/search`        |
| `click(index, event)`          | `POST /v1/{orgSlug}/indexes/{index}/feedback`      |
| `conversion(index, event)`     | `POST /v1/{orgSlug}/indexes/{index}/feedback`      |
| `feedback(index, event)`       | `POST /v1/{orgSlug}/indexes/{index}/feedback`      |
| `events(index, events)`        | `POST /v1/{orgSlug}/indexes/{index}/events`        |
| `filterValues(index, request)` | `POST /v1/{orgSlug}/indexes/{index}/filter-values` |

- `search` takes the fields of the public search request, plus `sessionId`, `customerId`, `partition`, `routing`, and `boost`. Both `mode: "search"` and `mode: "autocomplete"` return a `queryId`.
- `feedback` sends any action: `click`, `conversion`, `llm_judgment`, or `search_judgment`, with `source: "eval"` for a test run. `click` and `conversion` are short forms of it.
- `events` sends 1 to 50 behavior events in UBI fields, such as one `purchase` event per line of an order with its `order_id`, `value`, and `currency`.
- An error response rejects with a `RelevanError` that has `status` and `retryAfterSeconds`.
- Each request sends `X-Relevan-Integration: js-server/<version>`. A library on top of the client names itself with the `integration` option.
- `apiBaseUrl` defaults to `https://api.relevan.dev`. `fetch` replaces the global `fetch`.

### It stays out of the page

The `browser` export condition of `@relevan-dev/client/server` resolves to a module that throws, so a bundle for the page gets none of the server code. A bundler that ignores the condition still gets an error when the module loads in a browser, and `createRelevanServerClient` throws there too. The client also refuses a publishable key: use `createRelevanClient` for it.

## Ask AI

The `@relevan-dev/client/ask` entry calls the Ask AI routes of an index, with no framework:

```ts
import { createRelevanAskClient, parseAnswerMarkdown } from "@relevan-dev/client/ask";

const ask = createRelevanAskClient({ apiBaseUrl, orgSlug, indexName, publishableKey });
const turn = await ask.ask({
  conversationId: crypto.randomUUID(),
  messages: [
    { id: "m-1", role: "user", parts: [{ type: "text", text: "How do I rotate a key?" }] },
  ],
  onUpdate: (partial) => render(parseAnswerMarkdown(partial.text)),
});
await ask.rate({ turnId: turn.metadata.turnId, queryId: turn.citations[0].queryId, rating: "up" });
```

- `ask` reads the AI SDK UI message stream into a turn: the answer Markdown, the citations, the top results, and the metadata. It sends the search session of the tab, and keeps the session that the answer starts.
- `rate` posts a thumbs up or down to `/ask/feedback`. It never rejects.
- `trackClick` sends click feedback for a cited result. A result of another index that the Ask AI setting of the index lists has its `indexName`. Pass it, and the click goes to the feedback route of that index, with the same publishable key.
- `parseAnswerMarkdown` parses the answer into a tree with no HTML, for a renderer that builds elements. It reads the backslash escapes of the API, so `[1]\:` shows as `[1]:`.
- `relevanAskTransport` returns the options of the AI SDK `DefaultChatTransport`. See the [@relevan-dev/react README](https://github.com/relevan-dev/relevan-js/tree/main/packages/react#ask-ai).

## Publishable keys and allowed origins

A publishable key (`relevan_pub_...`) can search one index and post feedback to it. Nothing else. It is not a secret, so it can be in the page. The console creates it on the index page, with a list of allowed origins: exact `scheme://host[:port]` values, `https` only, except `http://localhost` and `http://127.0.0.1` for local development. A request from another origin gets 403. The per-IP, per-key, and per-org limits answer 429 with `Retry-After`.

## Privacy

- Without a collector, the client keeps the Relevan session id in `sessionStorage` under `relevan:session`. It ends with the browser tab.
- The collector keeps the session id, the waiting events, and the search of each shown object in `localStorage`, under keys that start with `relevan:collector:`. With consent, it keeps the `client_id` and its creation time there too. After `setConsent(false)`, it keeps only the fact that the shopper declined. It captures no URL.
- It sets no cookie, sends no credentials, and sends no `customerId`.
- Relevan records public clicks with the `public` feedback source, apart from the feedback of the customer.

## Development

See the [repository README](https://github.com/relevan-dev/relevan-js#development).
