---
"@relevan-dev/client": patch
---

Report a click that `trackClick` did not record. A click that the API answers with an error, such as 400, 403 or 500, or whose request fails, goes to the new `onClickError(error, event)` option, or to `console.warn` without it. Before, it looked like a success. `trackClick` still resolves to `undefined` and never rejects.

Do not send a click with no `queryId`, or with a position that is not a 0-based integer. It goes to `onClickError` instead.
