---
"@relevan-dev/client": minor
---

Add `@relevan-dev/client/ask` for the Ask AI routes: `createRelevanAskClient` streams an answer, rates it, and sends clicks on its citations; `relevanAskTransport` gives the options of the AI SDK `DefaultChatTransport`; and `parseAnswerMarkdown` parses an answer with no HTML. The search client now sends the session id that another client of the tab kept after it was created.
