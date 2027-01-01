# @relevan-dev/react

Search a Relevan index from a public web page with no server in between. The package has an Ask AI answer panel, a DocSearch adapter, a React hook, and an "Ask your AI" button. The `@relevan-dev/react/ask-your-agent` entry builds the agent deep links with no React.

The browser calls the public search routes of one index with a publishable key, through [`@relevan-dev/client`](https://github.com/relevan-dev/relevan-js/tree/main/packages/client).

## Install

```sh
npm install @relevan-dev/react
# Only for the DocSearch adapter:
npm install @docsearch/react @docsearch/css
```

`react` and `react-dom` 18 or 19 are peer dependencies. `@docsearch/react` 4 or 5 is an optional peer dependency. `@relevan-dev/client` comes with the package.

## The client

Create one client for each index, outside the render:

```ts
import { createRelevanClient } from "@relevan-dev/react";

const client = createRelevanClient({
  apiBaseUrl: "https://api.relevan.dev",
  orgSlug: "acme",
  indexName: "docs",
  publishableKey: "relevan_pub_...",
});
```

This is the client of [`@relevan-dev/client`](https://github.com/relevan-dev/relevan-js/tree/main/packages/client#the-client), with `X-Relevan-Integration: react/<version>` on its requests. The package also exports the rest of `@relevan-dev/client`: `RelevanError`, `publicIndexUrl`, the collector (also at `@relevan-dev/react/collector`), and the types. See the [`@relevan-dev/client` README](https://github.com/relevan-dev/relevan-js/tree/main/packages/client) for `client.search`, `client.trackClick`, the behavior event collector, and the script tag.

## DocSearch adapter

`relevanDocSearchProps` returns the props that make `<DocSearch>` search Relevan instead of Algolia:

```tsx
import "@docsearch/css";
import { DocSearch } from "@docsearch/react";
import { relevanDocSearchProps } from "@relevan-dev/react";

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
import { useRelevanSearch } from "@relevan-dev/react";

export function Results() {
  const search = useRelevanSearch({ client, size: 10 });
  return (
    <>
      <form
        role="search"
        onSubmit={(event) => {
          event.preventDefault();
          search.submit();
        }}
      >
        <input value={search.query} onChange={(event) => search.setQuery(event.target.value)} />
      </form>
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

The hook waits `debounceMs` (150 ms by default) after the last change of the query, and aborts the request of an older query. It returns `query`, `setQuery`, `submit`, `results`, `queryId`, `totalHits`, `isLoading`, `error`, and `trackClick(hit, position)`. `trackClick` uses the queryId of the shown results. The options `size` and `filters` go into each search.

- As the reader types, the hook searches in `mode: "autocomplete"`: a prefix match with no model calls. A query shorter than `minQueryLength` (2 by default) sends nothing and shows no results. On an index with no autocomplete field, the hook falls back to `mode: "search"` and keeps it for that client.
- `submit(query?)` runs a full search in `mode: "search"` at once, with no debounce and no minimum length. Call it on Enter, on a search button, or on "see all results". Relevan tunes the index from the clicks on `search` results, not on `autocomplete` results.
- `mode: "search"` or `mode: "autocomplete"` sets the mode as the reader types, with no fallback. `submit` still sends `search`.

## AskYourAgent

`<AskYourAgent>` opens a menu. The first item, "Connect with MCP", shows the MCP server URL of the index with a copy button, the `claude mcp add` command, and the steps for Claude, Cursor, VS Code, and ChatGPT. The reader adds the server with no sign-in and no key. Its `send_feedback` tool asks the agent to get the reader's consent first. Then come Claude, ChatGPT, and Perplexity. Each opens the assistant in a new tab with a prompt that points it at the keyless agent routes of the index. Pass the query that the reader typed as `question`:

```tsx
import { AskYourAgent } from "@relevan-dev/react";

<AskYourAgent
  apiBaseUrl="https://api.relevan.dev"
  orgSlug="acme"
  indexName="docs"
  question={search.query}
  siteName="Acme Docs"
/>;
```

The index needs a publishable key with agent access on, else the agent routes answer 404. `mcp={false}` hides the MCP item. `sessionId` defaults to the session that the Relevan client keeps, so the agent search joins the search session of the reader. With a collector on the page, pass it as `collector`, and the agent search joins its session.

To build the links with no React, use the `@relevan-dev/react/ask-your-agent` entry:

```ts
import { buildAgentLink, buildAgentPrompt } from "@relevan-dev/react/ask-your-agent";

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

## Ask AI

`<AskAi>` is an answer panel for the site. The reader asks a question, and the answer streams from the Ask AI route of the index with numbered citations of the site's pages. Ask AI must be on for the index in the console.

```tsx
import { AskAi, createRelevanAskClient } from "@relevan-dev/react";

const askClient = createRelevanAskClient({
  apiBaseUrl: "https://api.relevan.dev",
  orgSlug: "acme",
  indexName: "docs",
  publishableKey: "relevan_pub_...",
});

export function Answers() {
  return <AskAi client={askClient} />;
}
```

What the panel does:

- It renders the answer Markdown with no raw HTML. The answer is untrusted text, so each part becomes a React element or text, and a `<script>` in an answer shows as text.
- A citation `[n]` links to the page of its result. A link in the answer is a link only when it points to a result's page, or to the origin of a result or of the page. Other links show as text.
- Under each answer, a thumbs up and a thumbs down post the reader's rating to `POST /v1/public/{orgId}/indexes/{indexName}/ask/feedback` with the `turnId` and the `queryId` of the answer. The API takes a rating for 30 minutes after the answer, and then the thumbs go away. `thumbs={false}` hides them.
- A click on a cited page, or on a top result, sends click feedback with the queryId and the position of the result.
- A turn with no answer shows the top results. A turn that stopped shows why: the daily answer cap, a problem with the site's model key, no model, or the turn limit of the conversation. Each reason has text in `labels.closeReasons`, and `labels.closeReasonOther` covers a reason that a newer API adds.
- "New conversation" starts again with a new conversation id.
- Each question sends the search session of the tab, so a reader's searches and questions join. With a collector, pass it as `collector`, and the questions join its session.

The options of `createRelevanAskClient` are those of `createRelevanClient`, plus `partition` for an index with a partition field. The props of `<AskAi>`:

| Prop              | Default | What it does                                                            |
| ----------------- | ------- | ----------------------------------------------------------------------- |
| `client`          | none    | The client from `createRelevanAskClient`. Create it once.               |
| `initialQuestion` | none    | A question that the panel asks when it mounts. See below.               |
| `thumbs`          | `true`  | Shows the thumbs up and thumbs down under each answer.                  |
| `maxResults`      | `5`     | The most top results under a turn with no answer.                       |
| `mapUrl`          | none    | Gives the `href` of each link to a page. See below.                     |
| `persist`         | `true`  | Keeps the conversation in `sessionStorage` for the tab.                 |
| `onRate`          | none    | Called after a rating, with the entry, the rating, and whether it sent. |
| `labels`          | English | The text of the panel. `DEFAULT_ASK_AI_LABELS` has each key.            |
| `theme`           | none    | The `--relevan-*` custom properties. See [Branding](#branding).         |
| `className`       | none    | Adds a class to the root.                                               |

`initialQuestion` opens the panel with a question already asked, such as the query of a search page or an "Ask AI about this" link. The panel asks it once, after it restores the conversation of the tab, so the question joins that conversation. It does not ask it again when the last question of the conversation is the same, so a reload shows the answer and sends no new question. A change to the prop after the panel mounts asks nothing; give the panel a new `key` to ask a new question.

`mapUrl(url)` gets the absolute URL of a cited page and returns the `href` of its link. A site whose index stores its production URLs can open each page on the host of the reader, such as a dev or preview site: return the path for a URL of the site, and the URL as it is for another host. The panel still checks the URL itself, so a link to a page that is not a result stays text. `<AskAnswer>` takes `mapUrl` too.

An answer can also cite the other indexes that the Ask AI setting of the index lists. Each result then has the `indexName` of its index and its `source` label, and a click on it goes to the feedback route of that index.

`useRelevanAsk({ client })` gives the same conversation with no markup: `entries`, `isAnswering`, `ask`, `stop`, `reset`, `rate`, `canRate`, and `trackClick`. `<AskAnswer turn={...} />` renders the Markdown of one answer, and `parseAnswerMarkdown` parses it into a tree with no HTML. Pass `onResultClick={trackClick}` to send a click when the reader opens a cited page, and `citationLabel` to change the accessible name of a citation marker, which defaults to the `citation` label of `DEFAULT_ASK_AI_LABELS`.

### The InstantSearch Chat widget and AI SDK useChat

`relevanAskTransport()` returns the options of the AI SDK `DefaultChatTransport` for the Ask AI route: the URL, the key, the integration label, and the search session of the tab. A site with the InstantSearch `Chat` widget on Algolia Agent Studio moves to Relevan with one prop. Replace `agentId` with `transport`:

```diff
 import { Chat } from "react-instantsearch";
+import { relevanAskTransport } from "@relevan-dev/react";
+
+const transport = relevanAskTransport({
+  apiBaseUrl: "https://api.relevan.dev",
+  orgSlug: "acme",
+  indexName: "docs",
+  publishableKey: "relevan_pub_...",
+});

-<Chat agentId="YOUR_AGENT_ID" />
+<Chat transport={transport} />
```

The `Chat` widget then streams the Relevan answer and renders its Markdown. Its own thumbs work only with Agent Studio, so to collect ratings, use `<AskAi>`, or call `rate` of `createRelevanAskClient` with the `turnId` of the message metadata and the `queryId` of the `data-relevan-citations` part.

With AI SDK `useChat`:

```tsx
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport } from "ai";

const chatTransport = new DefaultChatTransport(
  relevanAskTransport({ apiBaseUrl, orgSlug, indexName, publishableKey }),
);

const chat = useChat({ transport: chatTransport });
```

The stream is the AI SDK UI message stream. Each message has a `source-url` part for each cited page and a `data-relevan-citations` part with `{ ref, objectId, queryId, position, url, title }` for each citation. The message metadata has the `conversationId`, the `turnId`, the `sessionId`, the `outcome`, and the `closeReason`.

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

### AskAi

`<AskAi>` uses the same defaults and the same custom properties, and four more:

| `theme` key       | Custom property              | Default                     |
| ----------------- | ---------------------------- | --------------------------- |
| `panelBackground` | `--relevan-panel-background` | `transparent`               |
| `panelPadding`    | `--relevan-panel-padding`    | `0`                         |
| `linkColor`       | `--relevan-link-color`       | The link color of the host. |
| `mutedColor`      | `--relevan-muted-color`      | `inherit`                   |

Its class names start with `relevan-ask`: `relevan-ask` (the root), `__log`, `__turn`, `__question`, `__answer`, `__citation`, `__note`, `__sources`, `__results`, `__rating`, `__rating-button`, `__form`, `__input`, `__button`, and `__reset`. `ASK_AI_CSS` has the base styles, all in `:where()`.

## Publishable keys and allowed origins

A publishable key (`relevan_pub_...`) can search one index and post feedback to it. Nothing else. It is not a secret, so it can be in the page. The console creates it on the index page, with a list of allowed origins: exact `scheme://host[:port]` values, `https` only, except `http://localhost` and `http://127.0.0.1` for local development. A request from another origin gets 403. The per-IP, per-key, and per-org limits answer 429 with `Retry-After`.

## Privacy

- Without a collector, the client keeps the Relevan session id in `sessionStorage` under `relevan:session`. It ends with the browser tab.
- The collector keeps the session id, the waiting events, and the search of each shown object in `localStorage`, under keys that start with `relevan:collector:`. With consent, it keeps the `client_id` and its creation time there too. After `setConsent(false)`, it keeps only the fact that the shopper declined. It captures no URL.
- `<AskAi>` keeps the conversation id and the shown questions and answers in `sessionStorage`, under a key that starts with `relevan:ask:`. "New conversation" removes it.
- It sets no cookie, sends no credentials, and sends no `customerId`.
- Relevan records public clicks with the `public` feedback source, apart from the feedback of the customer.

## Next.js

The components and `useRelevanSearch` are client modules (`"use client"`). A Next.js App Router server component can render them and call the agent-link helpers. [`examples/next`](https://github.com/relevan-dev/relevan-js/tree/main/examples/next) is such a page.

## Development

See the [repository README](https://github.com/relevan-dev/relevan-js#development).
