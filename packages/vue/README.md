# @relevan-dev/vue

[Relevan](https://relevan.dev) search for Vue 3: a composable, a search box, a results list, and a directive. Each picked result reports its click to Relevan, with no feedback code in your components.

By default the components search and report feedback through a route on your own server, `/api/relevan`, which keeps the secret API key there. [`@relevan-dev/nuxt`](https://github.com/relevan-dev/relevan-js/tree/main/packages/nuxt) adds that route to a Nuxt app. A single-page app with no server can search with a publishable key instead.

It needs Vue 3.5 or later.

## Why from the server

Relevan learns from feedback: the click on a result, and the conversion after it. Feedback that a browser sends with a publishable key is recorded as `public`, counts for less, and cannot include a conversion. Through the route, your server sends both with your API key, as `production` feedback, so they count in full.

## Quickstart with Nuxt

Use [`@relevan-dev/nuxt`](https://github.com/relevan-dev/relevan-js/tree/main/packages/nuxt). It installs this package, adds the route, and registers the components.

## Quickstart with Vue and a server

1. Install the package:

   ```sh
   npm install @relevan-dev/vue
   ```

2. Add the plugin:

   ```ts
   import { createRelevan } from "@relevan-dev/vue";
   import { createApp } from "vue";
   import { RouterLink } from "vue-router";

   createApp(App)
     .use(createRelevan({ linkComponent: RouterLink }))
     .mount("#app");
   ```

3. Serve `POST /api/relevan/search`, `/click`, and `/conversion` on your server with the secret key. `@relevan-dev/nuxt` and `@relevan-dev/next` implement this route, and a server of your own can follow the same contract with [`@relevan-dev/client/server`](https://github.com/relevan-dev/relevan-js/tree/main/packages/client#the-server-client).

4. Add a search box and a results list:

   ```vue
   <script setup lang="ts">
   import { RelevanResultLink, RelevanSearchBox, useRelevanSearch } from "@relevan-dev/vue";

   const { query, results, queryId, sessionId } = useRelevanSearch({ size: 10 });
   </script>

   <template>
     <RelevanSearchBox placeholder="Search the docs" search-path="/search" />

     <input v-model="query" type="search" />
     <ol>
       <li v-for="(hit, position) in results" :key="hit.id">
         <RelevanResultLink
           :href="String(hit.document.url)"
           :query-id="queryId!"
           :object-id="hit.id"
           :position="position"
           :session-id="sessionId"
         >
           {{ hit.document.title }}
         </RelevanResultLink>
       </li>
     </ol>
   </template>
   ```

   For a response that you already have, such as from a server render, `<RelevanResults :response="response" />` renders the list.

5. Report conversions. This step is required: the conversion is the strongest signal that Relevan learns from. Report it from your server at checkout or signup, or from the page:

   ```ts
   const reportConversion = useReportConversion();
   await reportConversion({ objectId: product.id, label: "purchase" });
   ```

## A single-page app with no server

```ts
import { createRelevan, publishableClient } from "@relevan-dev/vue";

app.use(
  createRelevan({
    index: "docs",
    client: publishableClient({ publishableKey: "relevan_pub_...", orgSlug: "acme" }),
  }),
);
```

The components then search Relevan from the browser, and each picked result sends its click from the browser with the publishable key. That feedback is `public`, so it counts less, and `useReportConversion` cannot report a conversion. Use a server where you have one.

## API

### `createRelevan(options?)`

The app plugin. It provides the client to the components and registers `v-relevan-click`.

| Option          | What it does                                                                                                                                       |
| --------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| `route`         | The path of the route on your server. Defaults to `/api/relevan`.                                                                                  |
| `index`         | The index, when the route serves more than one. With a publishable key, the index to search.                                                       |
| `sessionCookie` | Keep the session in the `relevan_sid` cookie of the route. Defaults to `true`. A function, such as `() => consent.value`, is read on each request. |
| `client`        | `(index) => client`: a client in place of the route, such as `publishableClient({...})`.                                                           |
| `linkComponent` | The component of result links, such as `RouterLink` or `NuxtLink`. It gets `to`. Defaults to an `<a>`.                                             |
| `navigate`      | Opens a link when the reader picks a suggestion with the keyboard. Defaults to `window.location.assign`.                                           |
| `fetch`         | The fetch function. Defaults to the global `fetch`.                                                                                                |

`provideRelevan(options)` sets the same options for the components inside one component. Without either, the components use `/api/relevan`.

### Components

- `<RelevanSearchBox>` shows suggestions (`mode: "autocomplete"`, 5 by default) as the reader types. A suggestion is a link to its `href-field` (default `url`). A click or Enter on a suggestion reports the click and opens the link, or emits `select(hit, position)` when you listen to it. Enter with no suggestion picked goes to `{search-path}?q={query}`, or emits `submit(query)`. With neither, it runs a full search in `mode: "search"` and shows its results. The box waits for `min-query-length` characters (2 by default), and falls back to `mode: "search"` on an index with no autocomplete field. Props: `index`, `size`, `mode`, `min-query-length`, `href-field`, `title-field`, `search-path`, `placeholder`, `label`. Slot: `hit` (`{ hit, position }`).
- `<RelevanResults :response>` renders the results of a search as links that report their clicks. Props: `href-field`, `title-field` (default `title`), `snippet-field`, `index`. Slots: `hit` (`{ hit, position }`) and `empty`.
- `<RelevanResultLink :href :query-id :object-id :position :session-id?>` is one result link, for results that you render with your own markup.

### `v-relevan-click`

Reports a click on any element of your own:

```vue
<article
  v-for="(hit, position) in results"
  :key="hit.id"
  v-relevan-click="{ queryId, objectId: hit.id, position }"
>
  ...
</article>
```

### `useRelevanSearch(options?)`

Searches as the reader types: it waits `debounceMs` (150 ms) after the last change and aborts an older request. It returns `query` (bind it with `v-model`), `submit`, `results`, `queryId`, `sessionId`, `totalHits`, `isLoading`, `error`, and `trackClick(hit, position)`. `size`, `mode`, `minQueryLength`, and `filters` can be refs or getters. It searches in the browser only.

- As the reader types, it searches in `mode: "autocomplete"`: a prefix match with no model calls. A query shorter than `minQueryLength` (2 by default) sends nothing. On an index with no autocomplete field, it falls back to `mode: "search"`.
- `submit(query?)` runs a full search in `mode: "search"` at once, with no debounce and no minimum length. Call it on Enter, on a search button, or on "see all results".
- `mode` sets the mode as the reader types, with no fallback. `submit` still sends `search`.

### `useReportConversion(index?)`

Returns a function that posts a conversion to the route: `{ label?, objectId?, queryId? }`. The route ties it to the last click on `objectId`. It never rejects, and resolves to `false` when the conversion was not reported. Prefer reporting it from your server where you can.

### `createRelevanRouteClient(options?)`

The client of the route, for code outside the components.

## How feedback works

- Every search response carries `searchContext.queryId`, an opaque string. The components keep it with each result and send it back as it is.
- A click on a result, or Enter on a suggestion, posts the queryId, the id of the result, and its 0-based position to `{route}/click` with a keepalive `fetch`, so it outlives the navigation.
- The route sends a `production` click to Relevan with the session and the customer, and remembers the click for a later conversion. See the README of [`@relevan-dev/nuxt`](https://github.com/relevan-dev/relevan-js/tree/main/packages/nuxt#how-feedback-works).
- With a publishable key, each request sends `X-Relevan-Integration: vue/<version>`.

## Development

See the [repository README](https://github.com/relevan-dev/relevan-js#development).
