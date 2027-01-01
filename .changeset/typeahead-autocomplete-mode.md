---
"@relevan-dev/client": minor
"@relevan-dev/react": minor
"@relevan-dev/vue": minor
"@relevan-dev/next": minor
"@relevan-dev/widget": minor
---

Search in `mode: "autocomplete"` as the reader types, and in `mode: "search"` on submit.

- `@relevan-dev/client` adds `searchAsYouType`, `isLongEnough`, and `DEFAULT_MIN_QUERY_LENGTH` (2). `searchAsYouType` falls back to `mode: "search"` when the index answers an autocomplete search with a 400 or a 503.
- `useRelevanSearch` of `@relevan-dev/react`, `@relevan-dev/vue`, and `@relevan-dev/next` searches in `autocomplete` by default, skips a query shorter than `minQueryLength` (2), and returns `submit(query?)`, which runs a full `search` at once.
- `<SearchBox>` of `@relevan-dev/next` and `<RelevanSearchBox>` of `@relevan-dev/vue` take `minQueryLength`, fall back to `search` on an index with no autocomplete field, and run a full `search` on Enter when neither `searchPath` nor `onSubmit` is set.
- The widget searches in `autocomplete` as the reader types (it was `search`), from 2 characters (`minQueryLength`, `data-relevan-min-query-length`). Enter with no highlighted result runs a full `search`, and a second Enter opens the first result. Set `mode: "search"` and `minQueryLength: 1` to keep the old behavior.
