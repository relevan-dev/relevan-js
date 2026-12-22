# @relevan-dev/instantsearch

A [Relevan](https://relevan.dev) search client for [Algolia InstantSearch](https://www.algolia.com/doc/guides/building-search-ui/what-is-instantsearch/js/). It works with InstantSearch.js, React InstantSearch, and Vue InstantSearch. Your widgets stay the same: you change the `searchClient` and add the `insights` option.

Feedback is on by default. Every hit carries the `queryId` of its Relevan search. A click on a hit is sent to Relevan as a click, with the position of the hit. A conversion that InstantSearch reports, such as `sendEvent("conversion", hit, "Product Ordered")`, is sent as a conversion. You write no tracking code.

## Install

```sh
npm install @relevan-dev/instantsearch
```

The package has no Algolia dependency. Keep the InstantSearch flavor that you use: `instantsearch.js` 4 or 5, `react-instantsearch` 7 or 8, or `vue-instantsearch`.

## Quickstart: server mode

Server mode is the recommended setup. The browser calls one route of your app, and the route calls Relevan with a secret API key. Relevan then stores the clicks and conversions as `production` feedback, the signal that its learning loop trains on.

1. Create the handler, and serve it from a route. In a Next.js App Router app, `lib/relevan.ts`:

   ```ts
   import { createRelevanInstantSearchHandler } from "@relevan-dev/instantsearch/server";

   export const relevan = createRelevanInstantSearchHandler({
     apiKey: process.env.RELEVAN_API_KEY!, // a read and write key; it stays on the server
     orgSlug: "acme",
     indexes: ["products"], // the indexes that the browser may search
   });
   ```

   And `app/api/relevan/route.ts`:

   ```ts
   import { relevan } from "../../../lib/relevan";

   export const POST = relevan;
   ```

   The handler is a function from a Fetch API `Request` to a `Response`, so it also runs in a Remix or React Router action, a SvelteKit or Astro endpoint, Hono, Bun, Deno, and Cloudflare Workers.

2. Point InstantSearch at the route:

   ```tsx
   "use client";

   import { createRelevanInstantSearch } from "@relevan-dev/instantsearch";
   import { Hits, InstantSearch, RefinementList, SearchBox } from "react-instantsearch";

   const { searchClient, insights } = createRelevanInstantSearch({ endpoint: "/api/relevan" });

   export function Search() {
     return (
       <InstantSearch indexName="products" searchClient={searchClient} insights={insights}>
         <SearchBox />
         <RefinementList attribute="brand" />
         <Hits />
       </InstantSearch>
     );
   }
   ```

3. Report the conversion where it happens. This step is required: a conversion is the strongest signal that Relevan gets. In server code, such as a checkout server action, it is one line:

   ```ts
   "use server";

   import { headers } from "next/headers";

   import { relevan } from "../lib/relevan";

   export async function placeOrder(sku: string) {
     // ... your checkout
     await relevan.reportConversion(await headers(), { objectId: sku, label: "purchase" });
   }
   ```

   The handler reads the session and the search of the clicked hit from its own cookies, so the conversion is tied to the search that led to it.

[`examples/instantsearch-next`](../../examples/instantsearch-next) is a complete Next.js app with these three steps.

### InstantSearch.js and Vue InstantSearch

The same two values go to the other flavors:

```ts
import { hits, instantsearch, searchBox } from "instantsearch.js";

const { searchClient, insights } = createRelevanInstantSearch({ endpoint: "/api/relevan" });
const search = instantsearch({ indexName: "products", searchClient, insights });
search.addWidgets([searchBox({ container: "#searchbox" }), hits({ container: "#hits" })]);
search.start();
```

InstantSearch.js 5 exports `instantsearch` and every widget by name from `instantsearch.js`. With InstantSearch.js 4, import the default export instead, and the widgets from `instantsearch.js/es/widgets`:

```ts
import instantsearch from "instantsearch.js";
import { hits, searchBox } from "instantsearch.js/es/widgets";
```

```vue
<ais-instant-search index-name="products" :search-client="searchClient" :insights="insights">
  <ais-search-box />
  <ais-hits />
</ais-instant-search>
```

## Browser mode: a publishable key

A site with no server can give the publishable key of the index instead of `endpoint`:

```ts
const { searchClient, insights, reportConversion } = createRelevanInstantSearch({
  apiBaseUrl: "https://api.relevan.dev",
  orgSlug: "acme",
  indexName: "products",
  publishableKey: "relevan_pub_...",
});
```

Browser mode has two limits that come from the publishable key:

- Relevan stores the feedback with `source: public` at the low tier. It stays out of the analytics and the learning loop until it is vetted.
- A publishable key cannot send a `conversion`. The adapter sends a conversion as a `purchase` event of the behavior collector instead, and an add-to-cart as an `add_to_cart` event.

It also searches one index: the index of the key. Facet counts come from the public filter-values route with the same key, as in server mode (see [Facet counts](#facet-counts)).

## How feedback works

`createRelevanInstantSearch` returns an `insights` option with an `insightsClient`. The InstantSearch insights middleware calls it instead of Algolia, and it loads no Algolia script.

| InstantSearch event                                                                                                 | Server mode                                                                | Browser mode                               |
| ------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- | ------------------------------------------ |
| A click on a hit (`clickedObjectIDsAfterSearch`), sent by `<Hits>`, `<InfiniteHits>`, and `sendEvent("click", ...)` | A `click` with `queryId`, `objectId`, and `position`, sent from the server | A `click` to the public feedback route     |
| `sendEvent("conversion", hit, name)` (`convertedObjectIDsAfterSearch`)                                              | A `conversion` with `label` set to the event name                          | A collector `purchase`                     |
| A purchase (`purchasedObjectIDsAfterSearch`, or `eventSubtype: "purchase"`)                                         | A `conversion` with the event name as `label` (default `purchase`)         | A collector `purchase` with the line value |
| An add-to-cart (`addedToCartObjectIDsAfterSearch`, or `eventSubtype: "addToCart"`)                                  | Not sent: an add-to-cart is not a closing event                            | A collector `add_to_cart`                  |
| Views and filter clicks                                                                                             | Not sent                                                                   | Not sent                                   |

InstantSearch counts positions from 1 across pages. Relevan counts from 0, so the adapter sends `position - 1`: the first hit of page 2, with 20 hits a page, has position 20.

The browser keeps the `queryId` and the position of each shown hit for 30 minutes in `localStorage`, so a click that InstantSearch sends with no `queryId`, and a later `reportConversion`, find their search.

Every request names the package in the `X-Relevan-Integration` header: `instantsearch/<version>`.

### `reportConversion`

In the browser:

```ts
reportConversion({ objectId: "sku-1", label: "signup" });
```

On the server, with the request or its headers:

```ts
await relevan.reportConversion(request, { objectId: "sku-1", label: "purchase" });
```

Both find the `queryId` of the search that showed the result. Without `objectId`, the server version uses the last clicked hit. It resolves to `true` when Relevan took the conversion and never rejects.

### Cookies

In server mode the handler sets two first-party, `HttpOnly` cookies for 30 minutes: `relevan_sid`, the Relevan session, and `relevan_clicks`, the last ten clicked hits with their `queryId`. They hold no personal data. Turn them off with `cookies: false` until the visitor consents, if your consent rules require it. `reportConversion` on the server then needs a `queryId`, a `sessionId`, or a `customerId`.

## The server handler

`createRelevanInstantSearchHandler(options)`:

| Option               |                                                                                                                                                                                                                                                                   |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `apiKey`             | A read and write API key. It is a secret.                                                                                                                                                                                                                         |
| `orgSlug`            | The slug of the organization.                                                                                                                                                                                                                                     |
| `indexes`            | The indexes that the browser may search and send feedback for, by the `indexName` of InstantSearch. Another index gets 403.                                                                                                                                       |
| `apiBaseUrl`         | Defaults to `https://api.relevan.dev`.                                                                                                                                                                                                                            |
| `customerId`         | `(request) => string \| undefined`: the id of the signed-in user, sent with searches and feedback.                                                                                                                                                                |
| `cookies`            | Defaults to `true`. See [Cookies](#cookies).                                                                                                                                                                                                                      |
| `browserConversions` | Defaults to `true`. A browser can forge the conversions that InstantSearch reports. Set it to `false` when you report each conversion with `reportConversion` from your server. Clicks are still sent: Relevan checks that each clicked hit came from the search. |
| `onWarning`          | Gets each warning. Defaults to `console.warn`.                                                                                                                                                                                                                    |
| `facetDebounceMs`    | Defaults to `150`. While a visitor types, a search waits this long after its results before it asks for facet counts, and skips the call if a newer search of the session came. Set `0` to ask on every search. See [Facet counts](#facet-counts).                |
| `fetch`              | The fetch function. Defaults to the global `fetch`.                                                                                                                                                                                                               |

The handler uses `createRelevanServerClient` from `@relevan-dev/client/server`. It throws when it loads in a browser bundle, so the key cannot reach the page.

## What InstantSearch parameters map to

| InstantSearch                 | Relevan                                                                                                                                     |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `query`                       | `query`. An empty query returns no hits: Relevan does not list an index without a query. Facets still get their counts.                     |
| `hitsPerPage`, `page`         | `size` (at most 100) and `from`. Relevan pages through the top 500 results, so `nbPages` stops there.                                       |
| `facetFilters`                | `attribute:value` becomes a term filter, and an OR of values of one attribute becomes a terms filter. `true` and `false` become booleans.   |
| `numericFilters`              | `>=`, `>`, `<=`, `<`, and `a:x TO y` become one range filter per attribute. A strict bound is kept as inclusive. `=` becomes a term filter. |
| `facets`, `maxValuesPerFacet` | The filter-values route. A number field gives `facets_stats` for `<RangeInput>` and `<RangeSlider>`.                                        |
| A search in a refinement list | The values of the facet that contain the text.                                                                                              |
| `attributesToSnippet`         | A snippet around the first matched word.                                                                                                    |

Highlights mark the words of each field that matched the query.

These parameters have no Relevan form. The adapter leaves them out of the search and warns once: a negated filter (`-brand:Acme`), an OR across attributes, `!=`, the `filters` string, and `tagFilters`.

### Facet counts

Facet counts come from the filter-values route. The adapter sends it the query and the filters of the search, so the counts cover the same documents as the hits, and they narrow as the reader types. An empty query is left out, and the counts then cover the whole index. A value list obeys the filters on the other attributes and ignores the filters on its own attribute, which is the behavior of a disjunctive facet.

The adapter asks for the counts after the search has answered, never at the same time, so the filter-values call reuses the work of the search. While the reader types, it debounces the call: a search that starts within 150 ms of the one before it waits 150 ms after its results, and if a newer search started meanwhile, it shows the last counts instead of asking again. A search after a pause waits for nothing. Change the delay with `facetDebounceMs`, on the handler in server mode and on `createRelevanInstantSearch` in browser mode, or set it to `0` to ask on every search.

## Migrating from Algolia

1. Create the Relevan index and load the same records. The Algolia `objectID` becomes the id of the document.
2. Mark the attributes of your refinement lists and range widgets as filterable in the mapping of the index.
3. Add the server route (see the [Quickstart](#quickstart-server-mode)), with a Relevan key in place of the Algolia admin key.
4. Replace `algoliasearch(appId, apiKey)` with `createRelevanInstantSearch({ endpoint })`, and pass `insights` in place of `insights: true`. Remove the `search-insights` script and the `aa("init")` call: the adapter replaces them.
5. Keep your widgets, templates, and routing. The `indexName` of InstantSearch is the name of the Relevan index.
6. Check the parameters that Relevan does not apply (see the table above). Replace a `filters` string with `<Configure facetFilters>` or `numericFilters`.
7. Keep your `sendEvent("conversion", ...)` calls. They now go to Relevan. Add `reportConversion` where a conversion happens outside InstantSearch.

Replica indexes for sorting have no counterpart: Relevan ranks by relevance. A `<SortBy>` that lists replicas searches an index of each name, which must be in `indexes`.

To compare Relevan and Algolia on live traffic, run the two search clients as two arms and tag the behavior events with the `experiment` option of the collector in `@relevan-dev/client`.

## License

[Apache-2.0](LICENSE)
