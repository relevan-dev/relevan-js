# @relevan-dev/next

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
  - @relevan-dev/react@0.4.0

## 0.1.3

### Patch Changes

- Updated dependencies [130e82c]
- Updated dependencies [02ce38d]
- Updated dependencies [130e82c]
- Updated dependencies [02ce38d]
- Updated dependencies [bf52b1e]
  - @relevan-dev/client@0.4.0
  - @relevan-dev/react@0.3.0

## 0.1.2

### Patch Changes

- 859cd06: Send feedback to `POST /v1/{org}/indexes/{index}/feedback`. `FEEDBACK_API_VERSION` is now `v1`. The API keeps `/v1-beta` as an alias, so older versions keep working.
- Updated dependencies [859cd06]
- Updated dependencies [859cd06]
- Updated dependencies [859cd06]
  - @relevan-dev/react@0.2.1
  - @relevan-dev/client@0.3.0

## 0.1.1

### Patch Changes

- Updated dependencies [35c34cf]
- Updated dependencies [35c34cf]
- Updated dependencies [12ccde1]
- Updated dependencies [f0c66f2]
  - @relevan-dev/client@0.2.0
  - @relevan-dev/react@0.2.0
