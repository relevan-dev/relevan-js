# @relevan-dev/docusaurus

[Relevan](https://relevan.dev) search for [Docusaurus](https://docusaurus.io) 3. The theme puts the DocSearch button in the navbar and opens the DocSearch modal on a Relevan index of your site. The modal, its styles, and its keyboard shortcuts are the ones that the Algolia theme of Docusaurus uses.

- The search shows only the docs version and the language of the page.
- Each picked result sends a click to Relevan with the queryId of the search and the position of the result.
- A result on your site opens through the Docusaurus router, with no page load, on production, a preview deploy, or localhost.
- The build can write the file that proves you control the domain.
- The modal footer shows a "Powered by Relevan" mark in place of the Algolia logo.

## Quick start

### 1. Index the site

Index your site from its sitemap. Docusaurus writes `sitemap.xml` with the classic preset. In the [Relevan console](https://console.relevan.dev), open **Indexes**, open the create menu, and choose **From a Website**. [Index a website from its sitemap](https://docs.relevan.dev/guides/sitemap-sources) gives each step.

Relevan crawls the site about once a day. A versioned docs site gets a `version` field on each docs page, and each page gets the `lang` of its `<html>` tag.

### 2. Make a publishable key

On the index page of the console, create a publishable key (`relevan_pub_...`), and add the origins of your site to its allowed origins. Add `http://localhost:3000` for `docusaurus start`. The key can only search the index and send feedback to it, so it is safe in the page.

### 3. Add the theme

```sh
npm install @relevan-dev/docusaurus
```

```ts
// docusaurus.config.ts
export default {
  // ...
  themes: ["@relevan-dev/docusaurus"],
  themeConfig: {
    relevan: {
      orgSlug: "acme",
      indexName: "docs",
      publishableKey: "relevan_pub_...",
    },
  },
};
```

To move from the Algolia theme, remove `themeConfig.algolia` and `@docusaurus/theme-search-algolia`, then add the lines above. The `SearchBar` theme component of this package takes the place of the Algolia one.

## Options

`themeConfig.relevan` has these fields:

| Field              | Default                   | What it does                                                                                                                                                               |
| ------------------ | ------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `orgSlug`          | required                  | The slug of the organization that owns the index.                                                                                                                          |
| `indexName`        | required                  | The name of the index.                                                                                                                                                     |
| `publishableKey`   | required                  | The publishable key of the index.                                                                                                                                          |
| `apiBaseUrl`       | `https://api.relevan.dev` | The base URL of the Relevan API.                                                                                                                                           |
| `contextualSearch` | `true`                    | Leaves out the pages of the other docs versions and the other locales. See [Versions and languages](#versions-and-languages).                                              |
| `verification`     | none                      | The body of the well-known file that proves you control the domain, such as `relevan-verify=...`. See [Prove the domain from the build](#prove-the-domain-from-the-build). |
| `placeholder`      | `Search docs`, translated | The placeholder of the search input.                                                                                                                                       |

A missing or wrong field fails `docusaurus build` and `docusaurus start` with a message that names the field.

## Versions and languages

With `contextualSearch` on, each search sends two filters:

- **Version.** On a docs page, the search leaves out the other versions of that docs plugin. On any other page, it shows the latest version of each docs plugin.
- **Language.** On a site with more than one language, the search leaves out the languages of the other locales. `pt-BR` and `pt-PT` are both `pt`.

Both are `notValues` filters. A page with no `version` or `lang` value, such as a blog post, still matches.

## Prove the domain from the build

A sitemap source crawls only a domain that you control. The proof is a DNS TXT record or a file at `/.well-known/relevan-verify.txt`. Set `verification` to the body of that file, as the domain gives it in `wellKnownFile.body`:

```ts
relevan: {
  // ...
  verification: "relevan-verify=...",
},
```

`docusaurus build` then writes the file. Deploy the site, and check the domain in the console or with `verify_domain`.

## Languages of the button and the modal

The button, the placeholder, and the texts of the modal use the translation ids of the Algolia theme, such as `theme.SearchBar.label` and `theme.SearchModal.placeholder`. A locale that Docusaurus translates for the Algolia theme, such as `fr`, gets its texts with no work. `docusaurus write-translations` lists the ids for your own translations.

## When search fails

When Relevan does not answer, or answers with an error such as `401` or `500`, the modal shows "Search is unavailable" and the console logs the reason once. When the index has no `version` or `lang` field, for example because the sitemap source did not find versioned docs, the search runs again without that filter, and later searches of the session leave it out.

## The search request

The theme sends its searches with the `X-Relevan-Integration: docusaurus/<version>` header. The searches and the clicks use the client of [`@relevan-dev/react`](https://github.com/relevan-dev/relevan-js/tree/main/packages/react). Each result reads these fields of a sitemap source page: `title`, `url`, `body` for the snippet, and `section` for the group, or else the first segment of the path.

## Example

[`examples/docusaurus`](https://github.com/relevan-dev/relevan-js/tree/main/examples/docusaurus) is a versioned site with two locales. Its Playwright tests check the filters, the clicks, the router navigation, and the verification file.
