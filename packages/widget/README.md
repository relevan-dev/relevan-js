# @relevan-dev/widget

A drop-in search box for any website. One `<script>` tag adds a search button and a modal that searches a Relevan index as the reader types. It works on Webflow, Framer, Squarespace, Wix, Astro, and plain HTML, with no build step and no server.

Each result that a reader picks sends a click to Relevan with the `queryId` of the search and the position of the result. The page needs no code for it.

The script is one file of about 18 KB (6.8 KB gzipped). It has no dependencies, and its styles stay inside a shadow root, so the page's CSS does not break it and it does not change the page.

## Quick start

You need a publishable key (`relevan_pub_...`) for the index, with the origins of your site in its allowed origins. The Relevan console creates it on the index page. The key can only search the index and send feedback to it, so it is safe in the page.

Paste this before `</body>`:

```html
<script
  src="https://cdn.jsdelivr.net/npm/@relevan-dev/widget@0.3/dist/relevan-widget.js"
  data-relevan-key="relevan_pub_..."
  data-relevan-org="acme"
  data-relevan-index="docs"
  defer
></script>
```

With no other markup, the widget adds a floating search button in the bottom-right corner. To put the button in your header, add the element where it goes:

```html
<relevan-search></relevan-search>
```

Or name a container: `data-relevan-mount="#site-nav"`. Ctrl+K, Cmd+K, and `/` open the modal from anywhere on the page.

### Where to paste it

| Platform    | Where                                                                                                                         |
| ----------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Webflow     | Site settings → Custom code → Footer code. Add an Embed element with `<relevan-search></relevan-search>` in the navbar.       |
| Framer      | Site settings → General → Custom code → End of `<body>` tag. Add an Embed component with `<relevan-search></relevan-search>`. |
| Squarespace | Settings → Advanced → Code injection → Footer. Add a Code block with `<relevan-search></relevan-search>`.                     |
| Wix         | Settings → Custom code → Add custom code, Body - end, all pages.                                                              |
| Plain HTML  | Before `</body>`.                                                                                                             |

The script reads `document.currentScript`, so it must load from a `<script src>` tag, not a module or a tag manager that injects it later. With a tag manager, use `RelevanWidget.init()`, shown below.

## Options

| Attribute                                                  | Option           | Default                   | What it does                                                                                                                                                                                                                                                                      |
| ---------------------------------------------------------- | ---------------- | ------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `data-relevan-key`                                         | `publishableKey` | required                  | The publishable key of the index.                                                                                                                                                                                                                                                 |
| `data-relevan-org`                                         | `orgSlug`        | required                  | The slug of the organization.                                                                                                                                                                                                                                                     |
| `data-relevan-index`                                       | `indexName`      | required                  | The name of the index.                                                                                                                                                                                                                                                            |
| `data-relevan-api`                                         | `apiBaseUrl`     | `https://api.relevan.dev` | The Relevan API.                                                                                                                                                                                                                                                                  |
| `data-relevan-mount`                                       | `container`      | a floating button         | The CSS selector of the element that gets the search button.                                                                                                                                                                                                                      |
| `data-relevan-placeholder`                                 | `placeholder`    | `Search`                  | The text of the button and the input.                                                                                                                                                                                                                                             |
| `data-relevan-size`                                        | `size`           | `8`                       | The most results to show.                                                                                                                                                                                                                                                         |
| `data-relevan-title-field`, `-url-field`, `-content-field` | `fields`         | `title`, `url`, `content` | The document fields of the title, the link, and the snippet. With no content field set, a result with no `content` field takes its snippet from `body`, the field of a sitemap source. A result with no `http`, `https`, or relative URL is not shown.                            |
| `data-relevan-mode`                                        | `mode`           | `autocomplete`            | The mode of the searches as the reader types. `autocomplete` matches the start of each word, with no model calls. On an index with no autocomplete field, the widget falls back to `search`. Set `search` to search in full on each keystroke. Enter always runs a full `search`. |
| `data-relevan-min-query-length`                            | `minQueryLength` | `2`                       | The fewest characters before the widget searches as the reader types. Enter searches from 1 character.                                                                                                                                                                            |
| `data-relevan-shortcut="off"`                              | `shortcut`       | on                        | Turns off Ctrl+K, Cmd+K, and `/`.                                                                                                                                                                                                                                                 |
|                                                            | `filters`        | none                      | The filters of each search.                                                                                                                                                                                                                                                       |
|                                                            | `navigate`       | `location.assign`         | Opens the URL of a result picked with Enter.                                                                                                                                                                                                                                      |

A script tag without the data attributes starts nothing and puts `RelevanWidget.init` on `window`, for a page that sets the options in code:

```html
<script src="https://cdn.jsdelivr.net/npm/@relevan-dev/widget@0.3/dist/relevan-widget.js"></script>
<script>
  RelevanWidget.init({
    publishableKey: "relevan_pub_...",
    orgSlug: "acme",
    indexName: "docs",
    container: "#site-nav",
    fields: { title: "name", url: "permalink" },
  });
</script>
```

After it starts, `window.RelevanWidget` also has `open(query?)`, `close()`, `reportConversion()`, and `destroy()`.

## npm

```sh
npm install @relevan-dev/widget
```

```ts
import { init } from "@relevan-dev/widget";

const widget = init({
  publishableKey: "relevan_pub_...",
  orgSlug: "acme",
  indexName: "docs",
  container: "#site-nav",
});
```

`init` defines the `<relevan-search>` element, so call it in the browser only, for example in an effect or a client-only island.

## Theming

Set any `--relevan-*` custom property on the element, or on any parent, in your own CSS:

```css
relevan-search {
  --relevan-font: 15px/1.5 Inter, sans-serif;
  --relevan-accent: #0f766e;
  --relevan-active-background: #ccfbf1;
  --relevan-radius: 6px;
}
```

| Property                      | Default                           |
| ----------------------------- | --------------------------------- |
| `--relevan-font`              | `inherit`                         |
| `--relevan-color`             | `#1f2328`                         |
| `--relevan-background`        | `#ffffff`                         |
| `--relevan-muted-color`       | `#656d76`                         |
| `--relevan-accent`            | `#4f46e5` (focus rings)           |
| `--relevan-accent-color`      | `#ffffff`                         |
| `--relevan-border-color`      | `#d0d7de`                         |
| `--relevan-radius`            | `10px`                            |
| `--relevan-button-background` | `#f6f8fa`                         |
| `--relevan-button-color`      | `inherit`                         |
| `--relevan-mark-background`   | `#fff3b0`                         |
| `--relevan-mark-color`        | `inherit`                         |
| `--relevan-active-background` | `#eef2ff`                         |
| `--relevan-overlay`           | `rgb(15 23 42 / 45%)`             |
| `--relevan-shadow`            | `0 24px 48px rgb(15 23 42 / 22%)` |
| `--relevan-modal-width`       | `640px`                           |
| `--relevan-z-index`           | `2147483000` (floating button)    |

For more control, style the parts: `relevan-search::part(button)`, `::part(modal)`, `::part(input)`, and `::part(hit)`.

## Feedback

Feedback is on by default. When a reader clicks a result, or picks one with the arrow keys and Enter, the widget posts a click to `POST /v1/public/{org}/indexes/{index}/feedback` with the `queryId` of the search that showed the result, its `objectId`, and its 0-based `position` in the response. The click goes out by a keepalive `fetch`, so it arrives after the page changes.

Relevan tunes the index from the clicks on `search` results, not on `autocomplete` results. So the widget types in `autocomplete`, which is fast and cheap, and Enter with no highlighted result runs a full `search`. A second Enter opens the first result of that search, and its click tunes the index. To tune from each click, as the widget did before 0.3, set `mode: "search"`.

Each request has the header `X-Relevan-Integration: widget/<version>`.

Feedback from a publishable key is stored at the low tier, apart from feedback that your server sends with a secret key.

### Conversions

A conversion is a goal that the reader reached after a search, such as a signup. Report it from the page that the result opened:

```js
RelevanWidget.reportConversion({ label: "signup" });
```

Or mark the form or the button, and the widget reports it on submit or click:

```html
<form data-relevan-conversion="signup">…</form>
```

The widget ties the conversion to the result that the reader last picked in the tab, in the last 30 minutes. Pass `objectId` to name another result.

The widget posts the conversion to `POST /v1/public/{org}/indexes/{index}/events` as a `conversion` event with the label, by a keepalive `fetch`. `reportConversion` resolves `true` when Relevan accepts it. It resolves `false`, and sends nothing, when the tab has no search session or no picked result and you pass no `objectId`, or when the label is empty or longer than 200 characters. Add `value` and `currency` to record the worth of the conversion:

```js
RelevanWidget.reportConversion({ label: "purchase", value: 49, currency: "USD" });
```

Like clicks, a conversion from a publishable key is stored at the low tier.

## Content security policy

The widget needs `script-src` for the host of the script and `connect-src https://api.relevan.dev`. It sets no cookie. It keeps the session id of the API and the last picked result in `sessionStorage`.
