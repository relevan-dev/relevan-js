# relevan-js

JavaScript and React clients for [Relevan](https://relevan.dev) search. They call the public search routes of an index with a publishable key, so a public web page can search an index with no server in between.

| Package                                                | What it is                                                                                                                                                                                                                                           |
| ------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [`@relevan-dev/client`](packages/client)               | A small, browser-safe client for the public routes: search, click tracking, and the behavior event collector (also as a script tag). No dependencies. Its `/server` entry is a client for the private routes with a secret API key, for server code. |
| [`@relevan-dev/react`](packages/react)                 | React on top of `@relevan-dev/client`: a DocSearch adapter, the `useRelevanSearch` hook, the `<AskYourAgent>` button with an MCP connect panel, and the agent-link helpers.                                                                          |
| [`@relevan-dev/next`](packages/next)                   | Next.js on top of both: search in server components and a route handler with a secret key, components that report clicks from the server, and a one-line `reportConversion`.                                                                         |
| [`@relevan-dev/vue`](packages/vue)                     | Vue 3 components and composables: a search box, a results list, `useRelevanSearch`, and `v-relevan-click`. Each picked result reports its click, through your server route by default or with a publishable key.                                     |
| [`@relevan-dev/nuxt`](packages/nuxt)                   | A Nuxt module on top of `@relevan-dev/vue`: a server route that searches with the secret key and reports clicks and conversions from Nitro, and a one-line `reportConversion`.                                                                       |
| [`@relevan-dev/docusaurus`](packages/docusaurus)       | A Docusaurus 3 theme: the DocSearch modal on a Relevan index, filtered to the docs version and the language of the page. Clicks go back to Relevan, and the build can write the domain verification file.                                            |
| [`@relevan-dev/widget`](packages/widget)               | A drop-in search button and modal for any website, from one script tag or `init()`. Clicks go back to Relevan by default. Themed with `--relevan-*` custom properties.                                                                               |
| [`@relevan-dev/instantsearch`](packages/instantsearch) | A search client for Algolia InstantSearch (JS, React, and Vue), with an `insights` client that sends clicks and conversions as feedback, and a server handler at `/server` that sends them with a secret key.                                        |
| [`@relevan-dev/ai`](packages/ai)                       | Search tools for the Vercel AI SDK, which also run in Mastra. The answer's cited results, the model's judgment of each search, and a one-line conversion go back to Relevan from the server.                                                         |
| [`@relevan-dev/langchain`](packages/langchain)         | A retriever and agent tools for LangChain JS and LangGraph. Each Document keeps its queryId, the answer's cited results and the model's judgment of each search go back to Relevan, and a conversion takes one line.                                 |

## Install

```sh
npm install @relevan-dev/react
# Only for the DocSearch adapter:
npm install @docsearch/react @docsearch/css
```

Without React, install `@relevan-dev/client` alone.

You need a publishable key (`relevan_pub_...`) for the index, with the origins of your site in its allowed origins. The Relevan console creates it on the index page. The key can only search the index and post feedback to it, so it is safe in the page.

## DocSearch drop-in

Replace the Algolia props of `<DocSearch>` with `relevanDocSearchProps`. The modal, its styles, and its keyboard shortcuts stay the same:

```tsx
import "@docsearch/css";
import { DocSearch } from "@docsearch/react";
import { createRelevanClient, relevanDocSearchProps } from "@relevan-dev/react";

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

Clicks on the results go back to Relevan with the position of each result. See the [`@relevan-dev/react` README](packages/react#docsearch-adapter) for the field mapping and the options.

## Agent links and MCP

`<AskYourAgent>` lets a reader take the question to their own AI assistant. Its menu opens Claude, ChatGPT, or Perplexity with a prompt that points at the keyless agent routes of the index, and its "Connect with MCP" item shows the MCP server URL of the index with the install steps:

```tsx
import { AskYourAgent } from "@relevan-dev/react";

<AskYourAgent
  apiBaseUrl="https://api.relevan.dev"
  orgSlug="acme"
  indexName="docs"
  question={query}
  siteName="Acme Docs"
/>;
```

Without React, build the same links from `@relevan-dev/react/ask-your-agent`:

```ts
import {
  buildAgentLink,
  buildAgentPrompt,
  buildAgentUrls,
} from "@relevan-dev/react/ask-your-agent";

const location = { apiBaseUrl: "https://api.relevan.dev", orgSlug: "acme", indexName: "docs" };
const href = buildAgentLink("claude", buildAgentPrompt({ ...location, question: "rate limits" }));
const { mcpUrl, agentMdUrl } = buildAgentUrls({ ...location, question: "rate limits" });
// mcpUrl:     https://api.relevan.dev/v1/public/acme/indexes/docs/mcp
// agentMdUrl: https://api.relevan.dev/v1/public/acme/indexes/docs/agent.md
```

The index needs a publishable key with agent access on, else the agent routes answer 404.

## Examples

- [`examples/next`](examples/next): a Next.js App Router page. A server component renders the client components and calls the agent-link helpers.
- [`examples/next-server`](examples/next-server): `@relevan-dev/next` with a route handler, a server-rendered results page, a search box, and a checkout server action that reports the conversion. Run it with `RELEVAN_API_KEY`, `RELEVAN_ORG`, and `RELEVAN_INDEX` set: `pnpm build && pnpm --filter example-next-server dev`.
- [`examples/nuxt`](examples/nuxt): `@relevan-dev/nuxt` with a search box, a server-rendered results page, a signup button, and a checkout server route that reports the conversion. Run it with `NUXT_RELEVAN_API_KEY`, `NUXT_RELEVAN_ORG`, and `NUXT_RELEVAN_INDEX` set: `pnpm build && pnpm --filter example-nuxt dev`.
- [`examples/instantsearch-next`](examples/instantsearch-next): a Next.js app with React InstantSearch, the server handler at `/api/relevan`, and a server action that reports a conversion. Set `RELEVAN_API_KEY`, `RELEVAN_ORG`, and `NEXT_PUBLIC_RELEVAN_INDEX`, then `pnpm --filter example-instantsearch-next dev`.
- [`examples/ai-agent`](examples/ai-agent): an agent on the Vercel AI SDK and the same agent in Mastra, with the search and feedback tools. Set `RELEVAN_API_KEY`, `RELEVAN_ORG`, `RELEVAN_INDEX`, and `ANTHROPIC_API_KEY`, then `pnpm build && pnpm --filter example-ai-agent ai-sdk "your question"` (or `mastra`).
- [`examples/langchain-agent`](examples/langchain-agent): a LangChain agent with the search and feedback tools, and a retrieval chain, both with the feedback handler. Set `RELEVAN_API_KEY`, `RELEVAN_ORG`, `RELEVAN_INDEX`, and `ANTHROPIC_API_KEY`, then `pnpm build && pnpm --filter example-langchain-agent agent "your question"` (or `rag`).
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

`@relevan-dev/react` imports `@relevan-dev/client` from its `dist/`, so run `pnpm build` before `lint` and `test`.

## Releasing

Versions and changelogs come from [Changesets](https://github.com/changesets/changesets). A pull request that changes a published package adds a changeset with `pnpm changeset`. On `main`, the Release workflow (`.github/workflows/release.yml`) opens a "chore: release packages" pull request that bumps the versions. Its version step, `pnpm version-packages`, also writes each new version into the `VERSION` constant of `src/version.ts` (`pnpm sync-versions`), which names the package in the `X-Relevan-Integration` header. Merging it publishes the new versions to npm.

The workflow publishes with [npm trusted publishing](https://docs.npmjs.com/trusted-publishers): GitHub Actions OIDC in the GitHub environment `npm`, with provenance, and no npm token. npm lets a package trust a workflow only after the package exists, so the first version of a new package is published by hand:

1. On `main`, as an npm user with publish rights in the `relevan-dev` npm organization and two-factor authentication on:

   ```sh
   pnpm install --frozen-lockfile
   pnpm build
   pnpm exec changeset publish   # asks for the one-time password
   ```

2. Trust the Release workflow for each new package. On npmjs.com, open the package, then Settings, Trusted Publisher, GitHub Actions: organization `relevan-dev`, repository `relevan-js`, workflow filename `release.yml`, environment `npm`, and allow `npm publish`. Or with a current npm (`npm install --global npm@latest`):

   ```sh
   npm trust github @relevan-dev/client --repo relevan-dev/relevan-js --file release.yml --env npm --allow-publish
   npm trust github @relevan-dev/react --repo relevan-dev/relevan-js --file release.yml --env npm --allow-publish
   ```

3. Optional: in the package settings, set Publishing access to "Require two-factor authentication and disallow tokens", so only the trusted workflow and a person with two-factor authentication can publish.

Until every package exists on npm, the Release workflow publishes nothing and says which package is missing.

## License

[Apache-2.0](LICENSE)
