# @relevan-dev/nuxt

## 0.1.0

### Minor Changes

- e5109d1: Add `@relevan-dev/nuxt`, a Nuxt module that adds a server route at `/api/relevan`. The route searches with the secret key from the runtime config and sends each click and conversion to Relevan from Nitro as `production` feedback. It registers the `@relevan-dev/vue` components on the route, and `reportConversion(event, ...)` reports a conversion in one line.

### Patch Changes

- Updated dependencies [35c34cf]
- Updated dependencies [12ccde1]
- Updated dependencies [f0c66f2]
- Updated dependencies [e5109d1]
  - @relevan-dev/client@0.2.0
  - @relevan-dev/vue@0.1.0
