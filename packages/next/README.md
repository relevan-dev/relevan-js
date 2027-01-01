# @relevan-dev/next

[Relevan](https://relevan.dev) search for Next.js. Search runs on your server with a secret API key, and every click and conversion is reported to Relevan from the server, with no feedback code in your pages.

- `@relevan-dev/next/server`: `search()` for server components and server actions, `relevanRoute()` for a route handler, `reportConversion()`, and `relevan()`, the server client from the environment.
- `@relevan-dev/next`: client components. `<SearchBox>` (suggestions as you type), `<SearchResults>`, `<ResultLink>`, `<RelevanProvider>`, `useRelevanSearch`, and `useReportConversion`.

It is built on `@relevan-dev/client/server` and `@relevan-dev/react`. It needs Next.js 15 or 16 and React 19.

## Why from the server

Relevan learns from feedback: the click on a result, and the conversion after it. Feedback that a browser sends with a publishable key is recorded as `public`, counts for less, and cannot include a conversion. This package sends both from your server with your API key, as `production` feedback, so they count in full.

## Quickstart

1. Install the package:

   ```sh
   npm install @relevan-dev/next
   ```

2. Set the environment of the server, such as in `.env.local`. The key is a read or write API key from the Relevan console. It never reaches the browser.

   ```sh
   RELEVAN_API_KEY=relevan_read_...
   RELEVAN_ORG=acme
   RELEVAN_INDEX=docs
   # RELEVAN_API_URL=https://api.relevan.dev   (the default)
   ```

3. Add the route handler, `app/api/relevan/[...path]/route.ts`:

   ```ts
   import { relevanRoute } from "@relevan-dev/next/server";

   export const { POST } = relevanRoute();
   ```

4. Add a search box. It works in a server component:

   ```tsx
   import { SearchBox } from "@relevan-dev/next";

   export default function Header() {
     return <SearchBox placeholder="Search the docs" searchPath="/search" />;
   }
   ```

5. Render a results page on the server:

   ```tsx
   // app/search/page.tsx
   import { SearchResults } from "@relevan-dev/next";
   import { search } from "@relevan-dev/next/server";

   export default async function SearchPage({
     searchParams,
   }: {
     searchParams: Promise<{ q?: string }>;
   }) {
     const { q } = await searchParams;
     if (!q) return null;
     const response = await search({ query: q, size: 10 });
     return <SearchResults response={response} snippetField="description" />;
   }
   ```

6. Report conversions. This step is required: the conversion is the strongest signal that Relevan learns from. In the server action or route of your checkout, signup, or other closing event:

   ```ts
   "use server";
   import { reportConversion } from "@relevan-dev/next/server";

   export async function placeOrder(formData: FormData) {
     // ...create the order...
     await reportConversion({ objectId: String(formData.get("productId")), label: "purchase" });
   }
   ```

That is all. Clicks need no code.

## How feedback works

```mermaid
sequenceDiagram
  participant B as Browser
  participant R as Your route handler
  participant A as Relevan API
  B->>R: POST /api/relevan/search
  R->>A: search with the secret key
  A-->>R: results + queryId + sessionId
  R-->>B: results, Set-Cookie relevan_sid
  B->>R: POST /api/relevan/click (queryId, objectId, position)
  R->>A: production click + sessionId + customerId
  R-->>B: Set-Cookie relevan_attr (the recent clicks)
  Note over B,R: later, at checkout
  R->>A: reportConversion: conversion + queryId of the last click + sessionId
```

- Every search response carries `searchContext.queryId`. `<SearchResults>`, `<SearchBox>`, and `<ResultLink>` keep it with each result.
- A click on a result, or Enter on a suggestion, posts the queryId, the id of the result, and its 0-based position to `{route}/click`. The route sends a `production` click to Relevan with the session id and the customer id. The post is a keepalive `fetch`, so it outlives the navigation.
- The session id is the first-party, HttpOnly cookie `relevan_sid`. It lasts 30 minutes from the last search or click.
- The route keeps the last 10 clicks of the reader for 24 hours in the HttpOnly cookie `relevan_attr`. `reportConversion({ objectId })` takes the queryId, the position, and the index of the last click on that object from it, and the session from `relevan_sid`. A conversion with no `objectId`, such as a signup, sends only the session and the customer.
- A conversion needs a queryId, a session, or a customer id. With none, `reportConversion` sends nothing.
- `reportConversion` never throws, so a lost conversion cannot break a checkout. It resolves to `false`, with a warning in the log, when Relevan did not take it.
- Each request to Relevan sends `X-Relevan-Integration: next/<version>`.
- Autocomplete searches return a queryId too, so a picked suggestion reports its click. Relevan does not tune the index from autocomplete, so the click on the full results page is the one that counts most.

### Cookies and consent

When the reader declines cookies, render the provider with `sessionCookie={false}`. The components then keep the session id in `sessionStorage` for the tab, send it in the body, and the route sets no cookie. A conversion then has no click to claim, so pass the `queryId` to `reportConversion` when you have it. To turn the cookies off for every reader, pass `sessionCookie: false` to `relevanRoute`.

```tsx
<RelevanProvider sessionCookie={consented}>{children}</RelevanProvider>
```

## Server API

### `relevanRoute(options?)`

The route handler of `app/api/relevan/[...path]/route.ts`. It serves `POST /search`, `POST /click`, and `POST /conversion`.

| Option            | What it does                                                                                                               |
| ----------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `index`           | The index to search. Defaults to `RELEVAN_INDEX`.                                                                          |
| `indexes`         | More indexes that a component may name with its `index` prop. The page can name no other index.                            |
| `customerId`      | `(request) => string \| undefined`: the id of the logged-in user, such as from your auth session. Relevan stores its hash. |
| `transformSearch` | `(search, { index, request }) => search`: change a search before it runs, such as to set the `partition` of the user.      |
| `conversions`     | Accept conversions that the page posts to `/conversion`. Defaults to `true`.                                               |
| `sessionCookie`   | Keep the session in the `relevan_sid` cookie. Defaults to `true`.                                                          |
| `client`          | A server client. Defaults to `relevan()`.                                                                                  |

The page can set only `query`, `size` (1 to 100), `from`, `filters`, `mode`, and `index`. The partition, the routing, the boost, and the customer id come from your server only. The route refuses a request from another site (by its `Origin` header) and a body that is not JSON. A 4xx answer of Relevan goes to the page as it is, and a 5xx becomes 502.

### `search(request, options?)`

Searches from a server component, a server action, or a route handler. `request` is the Relevan search request, plus `index` (defaults to `RELEVAN_INDEX`), `sessionId`, `customerId`, `partition`, `routing`, and `boost`. It continues the session of the `relevan_sid` cookie, and sets the cookie where Next.js allows it (a server action or a route handler, not a server component).

### `reportConversion(event, options?)`

`event` takes `label`, `objectId`, `queryId`, `index`, `customerId`, and `sessionId`. Everything is optional; see [How feedback works](#how-feedback-works).

### `relevan(options?)`

The server client of [`@relevan-dev/client/server`](https://github.com/relevan-dev/relevan-js/tree/main/packages/client#the-server-client) from the environment, for anything else: `feedback` with `llm_judgment` or `search_judgment`, `events` for purchase lines, or `filterValues`.

## Client API

All components are client components with plain props, so a server component can render them. Function props such as `renderHit` work only from a client component.

- `<RelevanProvider route? index? sessionCookie?>` sets the route (default `/api/relevan`), the index, and the cookie choice for the components inside it. Without it, the components use `/api/relevan`.
- `<SearchBox>` shows suggestions (`mode: "autocomplete"`, 5 by default) as the reader types. A suggestion is a link to its `hrefField` (default `url`). Enter on a suggestion reports the click and opens the link, or calls `onSelect`. Enter with no suggestion picked goes to `{searchPath}?q={query}`, or calls `onSubmit`. With neither, it runs a full search in `mode: "search"` and shows its results. The box waits for `minQueryLength` characters (2 by default), and falls back to `mode: "search"` on an index with no autocomplete field.
- `<SearchResults response>` renders the results of `search()` as links that report their clicks. It takes `hrefField`, `titleField` (default `title`), `snippetField`, `empty`, and `renderHit`.
- `<ResultLink href queryId objectId position sessionId?>` is one result link, for results that you render with your own markup in a server component.
- `useRelevanSearch(options)` is `useRelevanSearch` of `@relevan-dev/react` through the route: `query`, `setQuery`, `submit`, `results`, `queryId`, and `trackClick(hit, position)`. It searches in `mode: "autocomplete"` as the reader types, from 2 characters (`minQueryLength`), and `submit()` runs a full search in `mode: "search"`.
- `useReportConversion()` returns a function that posts a conversion to the route, for a button in the page. Prefer `reportConversion` on the server where you can.
- `createRelevanRouteClient(options)` returns a client of the `@relevan-dev/client` shape that calls the route. Pass it to `relevanDocSearchProps` of `@relevan-dev/react` for the DocSearch modal, with clicks reported from the server.

Links use `Link` of `next/link` by default. From a client component, `linkComponent` replaces it.

## The Pages Router

The client components work in the Pages Router. A Next.js app can have both routers, so add the route handler at `app/api/relevan/[...path]/route.ts` as above. In an API route of the Pages Router, pass the `Cookie` header to `reportConversion`:

```ts
import type { NextApiRequest, NextApiResponse } from "next";

import { reportConversion } from "@relevan-dev/next/server";

export default async function handler(request: NextApiRequest, response: NextApiResponse) {
  const reported = await reportConversion(
    { label: "signup" },
    { cookieHeader: request.headers.cookie ?? null },
  );
  response.status(200).json({ reported });
}
```

## The secret key stays on the server

`@relevan-dev/next/server` imports `server-only`, so a Next.js build fails when a client component imports it. Its `browser` export condition resolves to a module that throws, and the server client of `@relevan-dev/client/server` refuses to run in a browser.

## A static export

`output: "export"` has no server, so it has no route handler and no server feedback. Use `@relevan-dev/react` with a publishable key there.

## Example

[`examples/next-server`](https://github.com/relevan-dev/relevan-js/tree/main/examples/next-server) has the route handler, a server-rendered results page, a search box, a checkout server action, and a Pages Router API route.

## Development

See the [repository README](https://github.com/relevan-dev/relevan-js#development).
