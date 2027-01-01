# @relevan-dev/instantsearch

## 0.2.2

### Patch Changes

- Updated dependencies [5e96a27]
  - @relevan-dev/client@0.5.0

## 0.2.1

### Patch Changes

- Updated dependencies [130e82c]
- Updated dependencies [bf52b1e]
  - @relevan-dev/client@0.4.0

## 0.2.0

### Minor Changes

- 859cd06: Facet counts now follow the query: the adapter sends the search query to filter-values, leaves out an empty query, asks after the search has answered, and debounces the call while the reader types (`facetDebounceMs`, default 150). Browser mode with a publishable key gets facet counts from the public filter-values route. The adapter works with InstantSearch.js 5 and React InstantSearch 8, and the README shows the InstantSearch.js 5 imports.

### Patch Changes

- Updated dependencies [859cd06]
- Updated dependencies [859cd06]
  - @relevan-dev/client@0.3.0

## 0.1.0

### Minor Changes

- d8b1961: Add `@relevan-dev/instantsearch`, a search client for Algolia InstantSearch (InstantSearch.js, React InstantSearch, and Vue InstantSearch). Its insights client sends the clicks and conversions of InstantSearch to Relevan as feedback, and `@relevan-dev/instantsearch/server` sends them from the server with a secret key.

### Patch Changes

- Updated dependencies [35c34cf]
- Updated dependencies [12ccde1]
- Updated dependencies [f0c66f2]
  - @relevan-dev/client@0.2.0
