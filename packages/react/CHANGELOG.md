# @relevan-dev/react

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
