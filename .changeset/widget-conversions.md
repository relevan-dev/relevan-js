---
"@relevan-dev/widget": patch
---

Send conversions. `reportConversion` and `data-relevan-conversion` now post a `conversion` event to the public events route, tied to the result that the reader last picked, and resolve `true` when Relevan accepts it.
