# @relevan-dev/client

## 0.5.0

### Minor Changes

- 5e96a27: Search in `mode: "autocomplete"` as the reader types, and in `mode: "search"` on submit.
  
  - `@relevan-dev/client` adds `searchAsYouType`, `isLongEnough`, and `DEFAULT_MIN_QUERY_LENGTH` (2). `searchAsYouType` falls back to `mode: "search"` when the index answers an autocomplete search with a 400 or a 503.
  - `useRelevanSearch` of `@relevan-dev/react`, `@relevan-dev/vue`, and `@relevan-dev/next` searches in `autocomplete` by default, skips a query shorter than `minQueryLength` (2), and returns `submit(query?)`, which runs a full `search` at once.
  - `<SearchBox>` of `@relevan-dev/next` and `<RelevanSearchBox>` of `@relevan-dev/vue` take `minQueryLength`, fall back to `search` on an index with no autocomplete field, and run a full `search` on Enter when neither `searchPath` nor `onSubmit` is set.
  - The widget searches in `autocomplete` as the reader types (it was `search`), from 2 characters (`minQueryLength`, `data-relevan-min-query-length`). Enter with no highlighted result runs a full `search`, and a second Enter opens the first result. Set `mode: "search"` and `minQueryLength: 1` to keep the old behavior.

## 0.4.0

### Minor Changes

- 130e82c: Keep the `indexName` and the `source` label of each Ask AI result. An answer can cite the other indexes that the Ask AI setting of its index lists. `trackClick` of the Ask AI client takes the `indexName` of the result and sends the click to the feedback route of that index, with the publishable key of the client.

### Patch Changes

- bf52b1e: Report a click that `trackClick` did not record. A click that the API answers with an error, such as 400, 403 or 500, or whose request fails, goes to the new `onClickError(error, event)` option, or to `console.warn` without it. Before, it looked like a success. `trackClick` still resolves to `undefined` and never rejects.
  
  Do not send a click with no `queryId`, or with a position that is not a 0-based integer. It goes to `onClickError` instead.

## 0.3.0

### Minor Changes

- 859cd06: Add `filterValues` to the browser client for the public filter-values route, and `query` to the filter-values request of both clients, so facet counts narrow with the search query.
- 859cd06: Send feedback to `POST /v1/{org}/indexes/{index}/feedback`. `FEEDBACK_API_VERSION` is now `v1`. The API keeps `/v1-beta` as an alias, so older versions keep working.

## 0.2.0

### Minor Changes

- 35c34cf: Add `@relevan-dev/client/ask` for the Ask AI routes: `createRelevanAskClient` streams an answer, rates it, and sends clicks on its citations; `relevanAskTransport` gives the options of the AI SDK `DefaultChatTransport`; and `parseAnswerMarkdown` parses an answer with no HTML. The search client now sends the session id that another client of the tab kept after it was created.
- 12ccde1: Add `createRelevanSearchClient`, the search and click client without the collector, for small script-tag bundles.
- f0c66f2: Add `@relevan-dev/client/server`, a client for the private search, feedback, events, and filter-values routes with a secret API key. It refuses to load in a browser.
