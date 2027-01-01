# @relevan-dev/langchain

## 0.1.3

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

- 859cd06: Send feedback to `POST /v1/{org}/indexes/{index}/feedback`. `FEEDBACK_API_VERSION` is now `v1`. The API keeps `/v1-beta` as an alias, so older versions keep working.
- Updated dependencies [859cd06]
- Updated dependencies [859cd06]
  - @relevan-dev/client@0.3.0

## 0.1.0

### Minor Changes

- f522937: Add `@relevan-dev/langchain`, a Relevan retriever and agent tools for LangChain JS and LangGraph. Each Document keeps the queryId of its search in its metadata, the callback handler sends a judgment for each result that the answer cites, the feedback tool lets the model judge each search, and `reportConversion()` reports the outcome in one line.

### Patch Changes

- Updated dependencies [35c34cf]
- Updated dependencies [12ccde1]
- Updated dependencies [f0c66f2]
  - @relevan-dev/client@0.2.0
