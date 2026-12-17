---
"@relevan-dev/nuxt": minor
---

Add `@relevan-dev/nuxt`, a Nuxt module that adds a server route at `/api/relevan`. The route searches with the secret key from the runtime config and sends each click and conversion to Relevan from Nitro as `production` feedback. It registers the `@relevan-dev/vue` components on the route, and `reportConversion(event, ...)` reports a conversion in one line.
