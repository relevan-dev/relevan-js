# @relevan/react

Search a Relevan index from a public web page with no server in between. The package has a DocSearch adapter, a React hook, and an "Ask your AI" button. The `@relevan/react/ask-your-agent` entry builds the agent deep links with no React.

The browser calls the public search routes of one index with a publishable key. See [the public search design](../../docs/public-search-design.md) for the routes, the key, and the limits.

## Install

```sh
npm install @relevan/react
# Only for the DocSearch adapter:
npm install @docsearch/react @docsearch/css
```

`react` and `react-dom` 18 or 19 are peer dependencies. `@docsearch/react` 4 or 5 is an optional peer dependency.

## The client

Create one client for each index, outside the render:

```ts
import { createRelevanClient } from "@relevan/react";

const client = createRelevanClient({
  apiBaseUrl: "https://api.relevan.dev",
  orgSlug: "acme",
  indexName: "docs",
  publishableKey: "relevan_pub_...",
});
```

- `client.search(request)` posts to `POST /v1/public/{orgSlug}/indexes/{indexName}/search`. The request is the Relevan search request: `query`, `size`, `from`, `filters`, and `mode`. An error response rejects with a `RelevanError` that has `status` (403 for a blocked origin, 402 for a used-up quota, 429 for a rate limit) and `retryAfterSeconds`.
- `client.trackClick({ queryId, objectId, position })` posts a click to `POST .../feedback`. `position` is the 0-based index of the result in the response. It never rejects.

Each request sends the `x-api-key` and `X-Relevan-Integration: @relevan/react/<version>` headers.

## The collector

The collector sends clicks, product views, add-to-cart events, and purchases to Relevan, tied to the search that led to them. It needs no React. A page starts it in one of three ways.

### The script tag

The package ships `dist/relevan-collector.js`, one file of about 6 KB (2.5 KB gzipped). Load it from jsDelivr, or copy it to your own host for a strict content security policy:

```html
<script
  src="https://cdn.jsdelivr.net/npm/@relevan/react@0.1/dist/relevan-collector.js"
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
import { createRelevanClient } from "@relevan/react";

const client = createRelevanClient({
  apiBaseUrl: "https://api.relevan.dev",
  orgSlug: "acme",
  indexName: "shop",
  publishableKey: "relevan_pub_...",
  collect: true,
});

client.collector?.view({ objectId: "sku-1" });
```

Pass the client to `useRelevanSearch` or `relevanDocSearchProps` as usual. Create the client once per page, outside the render, so the page has one collector.

### The module

A page without React imports the collector from `@relevan/react/collector`:

```ts
import { createRelevanClient } from "@relevan/react";
import { createRelevanCollector } from "@relevan/react/collector";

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

## DocSearch adapter

`relevanDocSearchProps` returns the props that make `<DocSearch>` search Relevan instead of Algolia:

```tsx
import "@docsearch/css";
import { DocSearch } from "@docsearch/react";
import { relevanDocSearchProps } from "@relevan/react";

const docSearchProps = relevanDocSearchProps({ client });

export function Search() {
  return <DocSearch {...docSearchProps} />;
}
```

Create the props once, outside the render or in `useMemo`. DocSearch makes a new search client each time `transformSearchClient` changes.

- `transformSearchClient` answers the Algolia searches of DocSearch from Relevan. DocSearch searches on each keystroke, so the adapter waits `debounceMs` (150 ms by default) and sends only the newest query.
- `hitComponent` catches a click on a result, and `navigator` catches Enter. Both send a click with the queryId of the search and the position of the result in the Relevan response. A stored recent search sends no click.
- `appId`, `apiKey`, and `indices` are placeholders. DocSearch requires them, and the adapter does not call Algolia.

The options:

| Option            | Default                  | What it does                                                       |
| ----------------- | ------------------------ | ------------------------------------------------------------------ |
| `fields.title`    | `"title"`                | The document field of the result title (`hierarchy.lvl1`).         |
| `fields.url`      | `"url"`                  | The document field of the page URL. A hit with no URL is left out. |
| `fields.category` | `"category"`             | The document field of the result group (`hierarchy.lvl0`).         |
| `fields.content`  | `"content"`              | The document field of the snippet.                                 |
| `defaultCategory` | `"Results"`              | The group of a result with no category.                            |
| `snippetLength`   | `200`                    | The length of a snippet cut from the content field.                |
| `mapHit`          | `mapHitToDocSearch`      | Replaces the mapping. Return `undefined` to leave a hit out.       |
| `request`         | none                     | The `filters` and the `mode` of each search.                       |
| `debounceMs`      | `150`                    | The wait after the last keystroke.                                 |
| `navigate`        | `window.location.assign` | Opens the URL of a result on Enter. Pass the router of an SPA.     |

The snippet is the first highlight of the content field when the API sends one. Otherwise it is the start of the content field, with the matched terms marked. DocSearch renders the hit values as HTML, so the mapping escapes them and adds only `<mark>` tags. A custom `mapHit` must escape its values too: call `escapeHtml`, or start from `mapHitToDocSearch(hit, options)`.

## useRelevanSearch

```tsx
import { useRelevanSearch } from "@relevan/react";

export function Results() {
  const search = useRelevanSearch({ client, size: 10 });
  return (
    <>
      <input value={search.query} onChange={(event) => search.setQuery(event.target.value)} />
      {search.error ? <p role="alert">{search.error.message}</p> : null}
      <ol>
        {search.results.map((hit, position) => (
          <li key={hit.id}>
            <a href={String(hit.document.url)} onClick={() => search.trackClick(hit, position)}>
              {String(hit.document.title)}
            </a>
          </li>
        ))}
      </ol>
    </>
  );
}
```

The hook waits `debounceMs` (150 ms by default) after the last change of the query, and aborts the request of an older query. It returns `query`, `setQuery`, `results`, `queryId`, `totalHits`, `isLoading`, `error`, and `trackClick(hit, position)`. `trackClick` uses the queryId of the shown results. The options `size`, `filters`, and `mode` go into each search.

## AskYourAgent

`<AskYourAgent>` opens a menu. The first item, "Connect with MCP", shows the MCP server URL of the index with a copy button, the `claude mcp add` command, and the steps for Claude, Cursor, VS Code, and ChatGPT. The reader adds the server with no sign-in and no key. Its `send_feedback` tool asks the agent to get the reader's consent first. Then come Claude, ChatGPT, and Perplexity. Each opens the assistant in a new tab with a prompt that points it at the keyless agent routes of the index. Pass the query that the reader typed as `question`:

```tsx
import { AskYourAgent } from "@relevan/react";

<AskYourAgent
  apiBaseUrl="https://api.relevan.dev"
  orgSlug="acme"
  indexName="docs"
  question={search.query}
  siteName="Acme Docs"
/>;
```

The index needs a publishable key with agent access on, else the agent routes answer 404. `mcp={false}` hides the MCP item. `sessionId` defaults to the session that the Relevan client keeps, so the agent search joins the search session of the reader. With a collector on the page, pass it as `collector`, and the agent search joins its session.

To build the links with no React, use the `@relevan/react/ask-your-agent` entry:

```ts
import { buildAgentLink, buildAgentPrompt } from "@relevan/react/ask-your-agent";

const prompt = buildAgentPrompt({
  apiBaseUrl: "https://api.relevan.dev",
  orgSlug: "acme",
  indexName: "docs",
  question: "How do I rotate a key?",
});
const href = buildAgentLink("claude", prompt);
```

The prompt holds the MCP server URL, the exact `/agent/search?query=` URL with the question in it, and the `agent.md` URL. The web fetch of Claude only fetches a URL that appears in the conversation, and refuses a URL that looks like it holds a credential. So the URLs hold no key, and the search URL is complete in the prompt. The text of the prompt is fixed. It asks for no feedback: a chat app with only web fetch cannot send it. Feedback needs the MCP connector, or an agent that can send a `POST`, such as Claude Code. The prompt is at most 2,000 characters: a long question is cut.

`AGENT_PROVIDERS` lists each assistant with `autoSend`. Claude fills the prompt and waits for the reader (`"no"`). Perplexity sends it (`"yes"`). ChatGPT sends it for some account states only (`"varies"`).

**The prefill URLs are not a stable API.** No provider documents `https://claude.ai/new?q=`, `https://chatgpt.com/?q=`, or `https://www.perplexity.ai/search?q=` as a supported API. A provider can change or remove its URL at any time.

## Branding

Each visible part takes the brand of the host page. Relevan forces no color and no font.

### The DocSearch modal

The modal keeps the DocSearch styles. Set the DocSearch CSS variables on the page to brand it, as for any DocSearch site:

```css
:root {
  --docsearch-primary-color: #c2410c;
  --docsearch-highlight-color: #c2410c;
  --docsearch-text-color: #1c1917;
  --docsearch-modal-background: #fafaf9;
  --docsearch-hit-background: #ffffff;
}
```

The adapter does not set these variables. See the [DocSearch styling docs](https://docsearch.algolia.com/docs/styling) for the full list. The modal footer shows the Algolia logo, because DocSearch renders it. A host can hide it with `.DocSearch-Logo { display: none; }`. Set `poweredBy: true` on `relevanDocSearchProps` to add a "Powered by Relevan" mark to the footer.

### AskYourAgent

The defaults inherit from the host: `font: inherit`, `color: inherit`, a transparent button, and `currentColor` borders. The menu uses the `Canvas` and `CanvasText` system colors, so it follows the color scheme of the page. Change the look in one of three ways:

- The `theme` prop. Each value sets one `--relevan-*` custom property on the root element.
- The `--relevan-*` custom properties, set in the CSS of the host.
- The stable class names in `RELEVAN_CLASS_NAMES`. Most base styles use `:where()`, so they have no specificity, and any host rule wins. The menu links inherit the menu color and font with the specificity of one class, so a host rule on all links (`a { color }`) does not reach into the menu. To restyle them, use a selector such as `a.relevan-ask-agent__link`.
- `buttonClassName` adds a class of the host to the button, for example the class of the host's primary button.

```tsx
<AskYourAgent
  {...location}
  question={query}
  theme={{
    buttonBackground: "var(--brand)",
    buttonColor: "white",
    borderColor: "transparent",
    radius: "8px",
  }}
/>
```

| `theme` key        | Custom property               | Default          |
| ------------------ | ----------------------------- | ---------------- |
| `font`             | `--relevan-font`              | `inherit`        |
| `color`            | `--relevan-color`             | `inherit`        |
| `buttonBackground` | `--relevan-button-background` | `transparent`    |
| `buttonColor`      | `--relevan-button-color`      | `inherit`        |
| `buttonPadding`    | `--relevan-button-padding`    | `0.375em 0.75em` |
| `borderColor`      | `--relevan-border-color`      | `currentColor`   |
| `borderWidth`      | `--relevan-border-width`      | `1px`            |
| `radius`           | `--relevan-radius`            | `0.375em`        |
| `menuBackground`   | `--relevan-menu-background`   | `Canvas`         |
| `menuColor`        | `--relevan-menu-color`        | `CanvasText`     |
| `menuShadow`       | `--relevan-menu-shadow`       | `none`           |
| `menuZIndex`       | `--relevan-menu-z-index`      | `10`             |

| Class name                  | Element                                                 |
| --------------------------- | ------------------------------------------------------- |
| `relevan-ask-agent`         | The root. `className` adds to it.                       |
| `relevan-ask-agent__button` | The button.                                             |
| `relevan-ask-agent__menu`   | The menu list.                                          |
| `relevan-ask-agent__item`   | Each menu item.                                         |
| `relevan-ask-agent__link`   | Each assistant link, and the "Connect with MCP" button. |
| `relevan-ask-agent__mcp`    | The MCP URL panel.                                      |
| `relevan-powered-by`        | The "Powered by Relevan" mark.                          |

`poweredBy` adds a "Powered by Relevan" mark to the menu. It is off by default.

## Publishable keys and allowed origins

A publishable key (`relevan_pub_...`) can search one index and post feedback to it. Nothing else. It is not a secret, so it can be in the page. The console creates it on the index page, with a list of allowed origins: exact `scheme://host[:port]` values, `https` only, except `http://localhost` and `http://127.0.0.1` for local development. A request from another origin gets 403. The per-IP, per-key, and per-org limits answer 429 with `Retry-After`. See [the public search design](../../docs/public-search-design.md).

## Privacy

- Without a collector, the client keeps the Relevan session id in `sessionStorage` under `relevan:session`. It ends with the browser tab.
- The collector keeps the session id, the waiting events, and the search of each shown object in `localStorage`, under keys that start with `relevan:collector:`. With consent, it keeps the `client_id` and its creation time there too. After `setConsent(false)`, it keeps only the fact that the shopper declined. It captures no URL.
- It sets no cookie, sends no credentials, and sends no `customerId`.
- Relevan records public clicks with the `public` feedback source, apart from the feedback of the customer.

## Example app

`example/` is a Vite app with the DocSearch modal, a `useRelevanSearch` list, and the `AskYourAgent` button. It is not in the published package.

The components and `useRelevanSearch` are client modules (`"use client"`). A Next.js App Router server component can render them and call the agent-link helpers. `example/next/` is such a page. `pnpm --filter @relevan/react example:next` builds the package and the page.

```sh
VITE_RELEVAN_API=http://localhost:3001 VITE_RELEVAN_ORG=acme VITE_RELEVAN_INDEX=docs \
VITE_RELEVAN_KEY=relevan_pub_... pnpm --filter @relevan/react example  # http://localhost:5173
```

Vite reads the `VITE_RELEVAN_*` variables from the environment of the command. No env file is used. The key must allow the origin `http://localhost:5173`.

## Development

```sh
pnpm --filter @relevan/react build  # tsc to dist/, then the script-tag bundle
pnpm --filter @relevan/react test   # Vitest: Node tests and Chromium browser tests
pnpm --filter @relevan/react lint
```
