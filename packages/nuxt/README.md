# @relevan-dev/nuxt

[Relevan](https://relevan.dev) search for Nuxt. The module adds a server route that searches with your secret API key and reports every click and conversion to Relevan from Nitro, and registers the components of [`@relevan-dev/vue`](https://github.com/relevan-dev/relevan-js/tree/main/packages/vue) on that route. Your pages write no feedback code.

It needs Nuxt 4.

## Why from the server

Relevan learns from feedback: the click on a result, and the conversion after it. Feedback that a browser sends with a publishable key is recorded as `public`, counts for less, and cannot include a conversion. This module sends both from your server with your API key, as `production` feedback, so they count in full.

## Quickstart

1. Install the module:

   ```sh
   npx nuxi module add @relevan-dev/nuxt
   ```

   Or `npm install @relevan-dev/nuxt` and add it to `modules` in `nuxt.config.ts`:

   ```ts
   export default defineNuxtConfig({
     modules: ["@relevan-dev/nuxt"],
   });
   ```

2. Set the environment of the server, such as in `.env`. The key is a read or write API key from the Relevan console. Nuxt reads it at run time, so it is in no build output and never reaches the browser.

   ```sh
   NUXT_RELEVAN_API_KEY=relevan_read_...
   NUXT_RELEVAN_ORG=acme
   NUXT_RELEVAN_INDEX=docs
   # NUXT_RELEVAN_API_URL=https://api.relevan.dev   (the default)
   ```

   `RELEVAN_API_KEY`, `RELEVAN_ORG`, `RELEVAN_INDEX`, and `RELEVAN_API_URL`, the names that `@relevan-dev/next` reads, work too.

3. Add a search box, such as in `app.vue`. The components are imported by themselves:

   ```vue
   <template>
     <RelevanSearchBox placeholder="Search the docs" search-path="/search" />
     <NuxtPage />
   </template>
   ```

4. Render a results page on the server, `pages/search.vue`:

   ```vue
   <script setup lang="ts">
   import type { SearchResponse } from "@relevan-dev/vue";

   const route = useRoute();
   const query = computed(() => String(route.query.q ?? ""));
   const { data } = await useFetch<SearchResponse>("/api/relevan/search", {
     method: "POST",
     body: computed(() => ({ query: query.value, size: 10 })),
     immediate: query.value.length > 0,
     watch: [query],
   });
   </script>

   <template>
     <RelevanResults v-if="data" :response="data" snippet-field="description" />
   </template>
   ```

5. Report conversions. This step is required: the conversion is the strongest signal that Relevan learns from. In the server route of your checkout, signup, or other closing event:

   ```ts
   // server/api/checkout.post.ts
   export default defineEventHandler(async (event) => {
     const { productId } = await readBody(event);
     // ...create the order...
     await reportConversion(event, { objectId: productId, label: "purchase" });
   });
   ```

That is all. Clicks need no code.

## How feedback works

```mermaid
sequenceDiagram
  participant B as Browser
  participant R as Nitro route /api/relevan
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

- Every search response carries `searchContext.queryId`, an opaque string. `<RelevanResults>`, `<RelevanSearchBox>`, `<RelevanResultLink>`, and `v-relevan-click` keep it with each result and send it back as it is.
- A click on a result, or Enter on a suggestion, posts the queryId, the id of the result, and its 0-based position to `/api/relevan/click`. The route sends a `production` click to Relevan with the session id and the customer id. The post is a keepalive `fetch`, so it outlives the navigation.
- The session id is the first-party, HttpOnly cookie `relevan_sid`. It lasts 30 minutes from the last search or click.
- The route keeps the last 10 clicks of the reader for 24 hours in the HttpOnly cookie `relevan_attr`. `reportConversion(event, { objectId })` takes the queryId, the position, and the index of the last click on that object from it, and the session from `relevan_sid`. A conversion with no `objectId`, such as a signup, sends only the session and the customer.
- A conversion needs a queryId, a session, or a customer id. With none, `reportConversion` sends nothing.
- `reportConversion` never throws, so a lost conversion cannot break a checkout. It resolves to `false`, with a warning in the log, when Relevan did not take it.
- Each request to Relevan sends `X-Relevan-Integration: nuxt/<version>`.
- Autocomplete searches return a queryId too, so a picked suggestion reports its click. Relevan does not tune the index from autocomplete, so the click on the full results page is the one that counts most.

### Cookies and consent

When the reader declines cookies, set the cookie choice to false. The components then keep the session id in `sessionStorage` for the tab and send it in the body, and the route sets no cookie. A conversion then has no click to claim, so pass the `queryId` to `reportConversion` when you have it.

```ts
const sessionCookie = useRelevanSessionCookie();
sessionCookie.value = consented;
```

To turn the cookies off for every reader, set `relevan: { sessionCookie: false }` in `nuxt.config.ts`.

## Options

`relevan` in `nuxt.config.ts`. None of them is secret.

| Option          | What it does                                                                                              |
| --------------- | --------------------------------------------------------------------------------------------------------- |
| `route`         | The path of the route. Defaults to `/api/relevan`.                                                        |
| `index`         | The index to search. `NUXT_RELEVAN_INDEX` or `RELEVAN_INDEX` replaces it at run time.                     |
| `indexes`       | More indexes that a component may name with its `index` prop. The page can name no other index.           |
| `sessionCookie` | Keep the session in the `relevan_sid` cookie. Defaults to `true`.                                         |
| `conversions`   | Accept conversions that the page posts to `/conversion`. Defaults to `true`.                              |
| `serverHandler` | Add the route. Defaults to `true`. Turn it off to write the route yourself with `defineRelevanHandler()`. |

## Your own route: the customer and the partition

The page can set only `query`, `size` (1 to 100), `from`, `filters`, `mode`, and `index`. To add the id of the logged-in user, or a partition or filter of the user, turn off the module's route and write it with `defineRelevanHandler`:

```ts
// nuxt.config.ts
export default defineNuxtConfig({
  modules: ["@relevan-dev/nuxt"],
  relevan: { serverHandler: false },
});
```

```ts
// server/api/relevan/[...path].post.ts
export default defineRelevanHandler({
  customerId: async (event) => (await getUserSession(event)).user?.id,
  transformSearch: (search, { event }) => ({ ...search, partition: event.context.tenant }),
});
```

| Option                                             | What it does                                                                                                             |
| -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| `customerId`                                       | `(event) => string \| undefined`: the id of the logged-in user, such as from your auth session. Relevan stores its hash. |
| `transformSearch`                                  | `(search, { index, event }) => search`: change a search before it runs.                                                  |
| `index`, `indexes`, `conversions`, `sessionCookie` | As in nuxt.config.                                                                                                       |
| `client`                                           | A server client. Defaults to `useRelevanServer(event)`.                                                                  |

The route refuses a request from another site (by its `Origin` header) and a body that is not JSON. A 4xx answer of Relevan goes to the page as it is, and a 5xx becomes 502.

## Server utils

These are imported by themselves in `server/`, and by name from `@relevan-dev/nuxt/server`.

- `reportConversion(event, conversion, options?)`: `conversion` takes `label`, `objectId`, `queryId`, `index`, `customerId`, and `sessionId`. Everything is optional; see [How feedback works](#how-feedback-works).
- `relevanSearch(event, request)`: searches from a server route, continues the session of the `relevan_sid` cookie, and sets the cookie. `request` is the Relevan search request, plus `index`, `sessionId`, `customerId`, `partition`, `routing`, and `boost`.
- `useRelevanServer(event?)`: the server client of [`@relevan-dev/client/server`](https://github.com/relevan-dev/relevan-js/tree/main/packages/client#the-server-client) from the runtime config, for anything else: `feedback` with `llm_judgment` or `search_judgment`, `events` for purchase lines, or `filterValues`.
- `defineRelevanHandler(options?)`: the route, as above.

## In the app

The components `<RelevanSearchBox>`, `<RelevanResults>`, and `<RelevanResultLink>`, the directive `v-relevan-click`, and the composables `useRelevanSearch`, `useReportConversion`, and `useRelevanSessionCookie` are imported by themselves. Result links use `NuxtLink`. See [`@relevan-dev/vue`](https://github.com/relevan-dev/relevan-js/tree/main/packages/vue#api) for their props.

## The secret key stays on the server

The module sets `runtimeConfig.relevan.apiKey` to an empty string at build time, and Nuxt fills it from `NUXT_RELEVAN_API_KEY` when the server starts, so the key is in no build output. The server config is never sent to the browser; only `route` and `sessionCookie` are public. The server client of `@relevan-dev/client/server` refuses to run in a browser.

## A static site

`nuxt generate` with no server has no route and no server feedback. Use `@relevan-dev/vue` with `publishableClient` there.

## Example

[`examples/nuxt`](https://github.com/relevan-dev/relevan-js/tree/main/examples/nuxt) has the search box, a server-rendered results page, a signup button, and a checkout server route that reports the conversion.

## Development

See the [repository README](https://github.com/relevan-dev/relevan-js#development).
