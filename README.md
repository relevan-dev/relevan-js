# relevan-js

JavaScript and React clients for [Relevan](https://relevan.dev) search. They call the public search routes of an index with a publishable key, so a public web page can search an index with no server in between.

| Package                              | What it is                                                                                                                                                              |
| ------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [`@relevan/client`](packages/client) | A small, browser-safe client for the public routes: search, click tracking, and the behavior event collector (also as a script tag). No dependencies.                   |
| [`@relevan/react`](packages/react)   | React on top of `@relevan/client`: a DocSearch adapter, the `useRelevanSearch` hook, the `<AskYourAgent>` button with an MCP connect panel, and the agent-link helpers. |

## Install

```sh
npm install @relevan/react
# Only for the DocSearch adapter:
npm install @docsearch/react @docsearch/css
```

Without React, install `@relevan/client` alone.

You need a publishable key (`relevan_pub_...`) for the index, with the origins of your site in its allowed origins. The Relevan console creates it on the index page. The key can only search the index and post feedback to it, so it is safe in the page.

## DocSearch drop-in

Replace the Algolia props of `<DocSearch>` with `relevanDocSearchProps`. The modal, its styles, and its keyboard shortcuts stay the same:

```tsx
import "@docsearch/css";
import { DocSearch } from "@docsearch/react";
import { createRelevanClient, relevanDocSearchProps } from "@relevan/react";

const client = createRelevanClient({
  apiBaseUrl: "https://api.relevan.dev",
  orgSlug: "acme",
  indexName: "docs",
  publishableKey: "relevan_pub_...",
});
const docSearchProps = relevanDocSearchProps({ client });

export function Search() {
  return <DocSearch {...docSearchProps} />;
}
```

Clicks on the results go back to Relevan with the position of each result. See the [`@relevan/react` README](packages/react#docsearch-adapter) for the field mapping and the options.

## Agent links and MCP

`<AskYourAgent>` lets a reader take the question to their own AI assistant. Its menu opens Claude, ChatGPT, or Perplexity with a prompt that points at the keyless agent routes of the index, and its "Connect with MCP" item shows the MCP server URL of the index with the install steps:

```tsx
import { AskYourAgent } from "@relevan/react";

<AskYourAgent
  apiBaseUrl="https://api.relevan.dev"
  orgSlug="acme"
  indexName="docs"
  question={query}
  siteName="Acme Docs"
/>;
```

Without React, build the same links from `@relevan/react/ask-your-agent`:

```ts
import { buildAgentLink, buildAgentPrompt, buildAgentUrls } from "@relevan/react/ask-your-agent";

const location = { apiBaseUrl: "https://api.relevan.dev", orgSlug: "acme", indexName: "docs" };
const href = buildAgentLink("claude", buildAgentPrompt({ ...location, question: "rate limits" }));
const { mcpUrl, agentMdUrl } = buildAgentUrls({ ...location, question: "rate limits" });
// mcpUrl:     https://api.relevan.dev/v1/public/acme/indexes/docs/mcp
// agentMdUrl: https://api.relevan.dev/v1/public/acme/indexes/docs/agent.md
```

The index needs a publishable key with agent access on, else the agent routes answer 404.

## Examples

- [`examples/next`](examples/next): a Next.js App Router page. A server component renders the client components and calls the agent-link helpers.
- [`examples/vite`](examples/vite): a Vite app with the DocSearch modal, a `useRelevanSearch` list, and `<AskYourAgent>`. Run it against a real index:

  ```sh
  pnpm build
  VITE_RELEVAN_API=https://api.relevan.dev VITE_RELEVAN_ORG=acme VITE_RELEVAN_INDEX=docs \
  VITE_RELEVAN_KEY=relevan_pub_... pnpm --filter example-vite dev  # http://localhost:5173
  ```

  The key must allow the origin `http://localhost:5173`.

## Development

The repository is a pnpm workspace. Node 24 and pnpm 12 are required.

```sh
pnpm install
pnpm build            # tsc to dist/ in each package, and the collector script-tag bundle
pnpm lint             # oxlint, with type checking
pnpm format           # oxfmt --check (pnpm format:fix to write)
pnpm test:browser     # once: installs Chromium for the browser tests
pnpm test             # Vitest: Node tests and Chromium browser tests
pnpm build:examples   # builds examples/next and examples/vite
pnpm pack:check       # lists the files of each package tarball
```

`@relevan/react` imports `@relevan/client` from its `dist/`, so run `pnpm build` before `lint` and `test`.

## Releasing

Versions and changelogs come from [Changesets](https://github.com/changesets/changesets). A pull request that changes a published package adds a changeset with `pnpm changeset`. On `main`, the Release workflow opens a "chore: release packages" pull request that bumps the versions. Merging it publishes the new versions to npm with provenance. The workflow publishes only when the `NPM_TOKEN` repository secret is set.

## License

[Apache-2.0](LICENSE)
