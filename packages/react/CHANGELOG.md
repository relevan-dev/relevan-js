# @relevan-dev/react

## 0.4.0

### Minor Changes

- 5e96a27: Search in `mode: "autocomplete"` as the reader types, and in `mode: "search"` on submit.
  
  - `@relevan-dev/client` adds `searchAsYouType`, `isLongEnough`, and `DEFAULT_MIN_QUERY_LENGTH` (2). `searchAsYouType` falls back to `mode: "search"` when the index answers an autocomplete search with a 400 or a 503.
  - `useRelevanSearch` of `@relevan-dev/react`, `@relevan-dev/vue`, and `@relevan-dev/next` searches in `autocomplete` by default, skips a query shorter than `minQueryLength` (2), and returns `submit(query?)`, which runs a full `search` at once.
  - `<SearchBox>` of `@relevan-dev/next` and `<RelevanSearchBox>` of `@relevan-dev/vue` take `minQueryLength`, fall back to `search` on an index with no autocomplete field, and run a full `search` on Enter when neither `searchPath` nor `onSubmit` is set.
  - The widget searches in `autocomplete` as the reader types (it was `search`), from 2 characters (`minQueryLength`, `data-relevan-min-query-length`). Enter with no highlighted result runs a full `search`, and a second Enter opens the first result. Set `mode: "search"` and `minQueryLength: 1` to keep the old behavior.

### Patch Changes

- Updated dependencies [5e96a27]
  - @relevan-dev/client@0.5.0

## 0.3.0

### Minor Changes

- 02ce38d: Add `initialQuestion` to `<AskAi>`. A page can open the panel with a question already asked, such as the query of a search page. The panel asks it once when it mounts, after it restores the conversation of the tab, and does not ask it again after a reload.
- 130e82c: Add `mapUrl` to `<AskAi>` and `<AskAnswer>`. It gives the `href` of each link to a page, such as the path of a production URL on a dev or preview site. A click on a cited page of another index now sends its click feedback to that index.

### Patch Changes

- 02ce38d: Escape a highlight of the DocSearch adapter once. The API sends the text of a highlight already escaped, and the adapter escaped it again, so a snippet showed `it&#39;s` for `it's` and `&amp;` for `&`. The adapter now decodes the text of a highlight and escapes it once. The matched words stay in `<mark>` tags, and any other markup in the text shows as text.
- Updated dependencies [130e82c]
- Updated dependencies [bf52b1e]
  - @relevan-dev/client@0.4.0

## 0.2.1

### Patch Changes

- 859cd06: Make `onResultClick` and `citationLabel` of `<AskAnswer>` optional. `citationLabel` defaults to the `citation` label of `DEFAULT_ASK_AI_LABELS`. Pass `onResultClick={trackClick}` to send click feedback.
- Updated dependencies [859cd06]
- Updated dependencies [859cd06]
  - @relevan-dev/client@0.3.0

## 0.2.0

### Minor Changes

- 35c34cf: Add `<AskAi>`, an Ask AI answer panel with streamed Markdown, citations of the site's pages, thumbs on each answer, and click feedback on cited pages, plus `useRelevanAsk`, `createRelevanAskClient`, and `relevanAskTransport` for the InstantSearch `Chat` widget and AI SDK `useChat`.

### Patch Changes

- Updated dependencies [35c34cf]
- Updated dependencies [12ccde1]
- Updated dependencies [f0c66f2]
  - @relevan-dev/client@0.2.0
