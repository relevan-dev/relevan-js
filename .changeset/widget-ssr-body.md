---
"@relevan-dev/widget": patch
---

Import the widget on a server. The package no longer reads `HTMLElement` when it loads, so a server render or a `next build` that imports it no longer fails with "HTMLElement is not defined". Call `init` in the browser.

Show the snippet of a sitemap page. With no `content` field in the options, a result with no `content` field takes its snippet and highlight from `body`, the text field of a sitemap source.
