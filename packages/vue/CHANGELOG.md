# @relevan-dev/vue

## 0.2.0

### Minor Changes

- 5e96a27: Search in `mode: "autocomplete"` as the reader types, and in `mode: "search"` on submit.
  
  - `@relevan-dev/client` adds `searchAsYouType`, `isLongEnough`, and `DEFAULT_MIN_QUERY_LENGTH` (2). `searchAsYouType` falls back to `mode: "search"` when the index answers an autocomplete search with a 400 or a 503.
  - `useRelevanSearch` of `@relevan-dev/react`, `@relevan-dev/vue`, and `@relevan-dev/next` searches in `autocomplete` by default, skips a query shorter than `minQueryLength` (2), and returns `submit(query?)`, which runs a full `search` at once.
  - `<SearchBox>` of `@relevan-dev/next` and `<RelevanSearchBox>` of `@relevan-dev/vue` take `minQueryLength`, fall back to `search` on an index with no autocomplete field, and run a full `search` on Enter when neither `searchPath` nor `onSubmit` is set.
  - The widget searches in `autocomplete` as the reader types (it was `search`), from 2 characters (`minQueryLength`, `data-relevan-min-query-length`). Enter with no highlighted result runs a full `search`, and a second Enter opens the first result. Set `mode: "search"` and `minQueryLength: 1` to keep the old behavior.

### Patch Changes

- Updated dependencies [5e96a27]
  - @relevan-dev/client@0.5.0

## 0.1.2

### Patch Changes

- Updated dependencies [130e82c]
- Updated dependencies [bf52b1e]
  - @relevan-dev/client@0.4.0

## 0.1.1

### Patch Changes

- Updated dependencies [859cd06]
- Updated dependencies [859cd06]
  - @relevan-dev/client@0.3.0

## 0.1.0

### Minor Changes

- e5109d1: Add `@relevan-dev/vue`, Relevan search for Vue 3: a plugin, `useRelevanSearch`, `<RelevanSearchBox>`, `<RelevanResults>`, `<RelevanResultLink>`, and `v-relevan-click`. Each picked result reports its click with its queryId and position, through the app's server route by default or with a publishable key, and `useReportConversion` reports a conversion in one call.

### Patch Changes

- Updated dependencies [35c34cf]
- Updated dependencies [12ccde1]
- Updated dependencies [f0c66f2]
  - @relevan-dev/client@0.2.0
