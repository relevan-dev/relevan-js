# @relevan-dev/widget

## 0.2.3

### Patch Changes

- 1d13a3c: Show the text of a highlight once: the widget decodes the escaped text that the API sends, so an apostrophe no longer shows as `&#39;`, and escaped markup still shows as text.
- 52b68ff: Import the widget on a server. The package no longer reads `HTMLElement` when it loads, so a server render or a `next build` that imports it no longer fails with "HTMLElement is not defined". Call `init` in the browser.
  
  Show the snippet of a sitemap page. With no `content` field in the options, a result with no `content` field takes its snippet and highlight from `body`, the text field of a sitemap source.
- Updated dependencies [130e82c]
- Updated dependencies [bf52b1e]
  - @relevan-dev/client@0.4.0

## 0.2.2

### Patch Changes

- 859cd06: Send conversions. `reportConversion` and `data-relevan-conversion` now post a `conversion` event to the public events route, tied to the result that the reader last picked, and resolve `true` when Relevan accepts it.
- Updated dependencies [859cd06]
- Updated dependencies [859cd06]
  - @relevan-dev/client@0.3.0

## 0.2.1

### Patch Changes

- 62c6a76: Load the widget from `@relevan-dev/widget@0.2` on jsDelivr in the README. The `@0.1` URL returned 404, because 0.2.0 is the first published version.

## 0.2.0

### Minor Changes

- 12ccde1: Add `@relevan-dev/widget`, a drop-in search button and modal for any website, from one script tag or `init()`. Each picked result sends a click with its queryId and position.

### Patch Changes

- Updated dependencies [35c34cf]
- Updated dependencies [12ccde1]
- Updated dependencies [f0c66f2]
  - @relevan-dev/client@0.2.0
