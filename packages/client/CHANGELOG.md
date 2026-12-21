# @relevan-dev/client

## 0.2.0

### Minor Changes

- 35c34cf: Add `@relevan-dev/client/ask` for the Ask AI routes: `createRelevanAskClient` streams an answer, rates it, and sends clicks on its citations; `relevanAskTransport` gives the options of the AI SDK `DefaultChatTransport`; and `parseAnswerMarkdown` parses an answer with no HTML. The search client now sends the session id that another client of the tab kept after it was created.
- 12ccde1: Add `createRelevanSearchClient`, the search and click client without the collector, for small script-tag bundles.
- f0c66f2: Add `@relevan-dev/client/server`, a client for the private search, feedback, events, and filter-values routes with a secret API key. It refuses to load in a browser.
