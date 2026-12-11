# Changesets

A pull request that changes a published package adds a changeset:

```sh
pnpm changeset
```

Pick the packages, the bump (`patch`, `minor`, or `major`), and write one line for the changelog. The release workflow on `main` collects the changesets into a "chore: release packages" pull request. Merging that pull request publishes the new versions to npm.

See [the Changesets docs](https://github.com/changesets/changesets).
