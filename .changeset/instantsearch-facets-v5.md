---
"@relevan-dev/instantsearch": minor
---

Facet counts now follow the query: the adapter sends the search query to filter-values, leaves out an empty query, asks after the search has answered, and debounces the call while the reader types (`facetDebounceMs`, default 150). Browser mode with a publishable key gets facet counts from the public filter-values route. The adapter works with InstantSearch.js 5 and React InstantSearch 8, and the README shows the InstantSearch.js 5 imports.
