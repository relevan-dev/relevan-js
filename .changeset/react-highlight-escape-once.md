---
"@relevan-dev/react": patch
---

Escape a highlight of the DocSearch adapter once. The API sends the text of a highlight already escaped, and the adapter escaped it again, so a snippet showed `it&#39;s` for `it's` and `&amp;` for `&`. The adapter now decodes the text of a highlight and escapes it once. The matched words stay in `<mark>` tags, and any other markup in the text shows as text.
