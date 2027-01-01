// The markup of the `<relevan-search>` element, built with DOM calls. Text from
// documents goes in as text nodes, never as HTML.

import type { TextPart, WidgetHit } from "./hits.js";

import { WIDGET_CSS } from "./styles.js";

const SEARCH_ICON =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>';

function element<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attributes: Record<string, string> = {},
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(attributes)) {
    node.setAttribute(name, value);
  }
  if (text !== undefined) {
    node.textContent = text;
  }
  return node;
}

function textParts(parts: readonly TextPart[]): Node[] {
  return parts.map((part) =>
    part.marked ? element("mark", {}, part.text) : document.createTextNode(part.text),
  );
}

function isMac(): boolean {
  return /Mac|iPhone|iPad/.test(navigator.userAgent);
}

/** The parts of the element that it wires up. */
export interface View {
  style: HTMLStyleElement;
  trigger: HTMLButtonElement;
  dialog: HTMLDialogElement;
  input: HTMLInputElement;
  close: HTMLButtonElement;
  list: HTMLUListElement;
  status: HTMLParagraphElement;
}

/** Builds the search button and the modal. */
export function buildView(settings: {
  placeholder: string;
  shortcut: boolean;
  modalOnly: boolean;
}): View {
  const { placeholder } = settings;
  const style = element("style", {}, WIDGET_CSS);
  const trigger = element("button", {
    class: "trigger",
    part: "button",
    type: "button",
    "aria-haspopup": "dialog",
  });
  trigger.innerHTML = SEARCH_ICON;
  trigger.append(element("span", { class: "label" }, placeholder));
  if (settings.shortcut) {
    trigger.append(element("kbd", { "aria-hidden": "true" }, isMac() ? "⌘K" : "Ctrl K"));
  }
  trigger.hidden = settings.modalOnly;
  const dialog = element("dialog", { part: "modal", "aria-label": placeholder });
  const bar = element("div", { class: "bar" });
  bar.innerHTML = SEARCH_ICON;
  const input = element("input", {
    class: "input",
    part: "input",
    type: "search",
    role: "combobox",
    "aria-expanded": "false",
    "aria-controls": "relevan-results",
    "aria-autocomplete": "list",
    "aria-label": placeholder,
    placeholder,
    autocomplete: "off",
    spellcheck: "false",
    enterkeyhint: "go",
  });
  const close = element("button", { class: "close", type: "button" }, "Esc");
  bar.append(input, close);
  const list = element("ul", { class: "list", id: "relevan-results", role: "listbox" });
  const status = element("p", { class: "status", role: "status" });
  status.hidden = true;
  const footer = element("div", { class: "footer" });
  const credit = element(
    "a",
    { href: "https://relevan.dev", target: "_blank", rel: "noopener" },
    "Search by Relevan",
  );
  footer.append(element("span", {}, "↑↓ to move · ↵ to search or open"), credit);
  dialog.append(bar, list, status, footer);
  return { style, trigger, dialog, input, close, list, status };
}

/** One row of the result list: a link with the title and the snippet. */
export function resultItem(hit: WidgetHit, index: number): HTMLLIElement {
  const link = element("a", {
    class: "hit",
    part: "hit",
    role: "option",
    id: `relevan-hit-${String(index)}`,
    href: hit.url,
    "aria-selected": "false",
    "data-index": String(index),
    tabindex: "-1",
  });
  const snippet = element("span", { class: "snippet" });
  snippet.append(...textParts(hit.snippet));
  link.append(element("span", { class: "title" }, hit.title), snippet);
  const item = element("li", { role: "presentation" });
  item.append(link);
  return item;
}
