// `init` sets up the widget for one index: the client, the `<relevan-search>`
// element, the keyboard shortcut, and the conversion helpers.

import { createRelevanSearchClient } from "@relevan-dev/client";

import {
  ELEMENT_NAME,
  RelevanSearchElement,
  type WidgetContext,
  setDefaultContext,
} from "./element.js";
import { type Conversion, INTEGRATION, sendConversion } from "./feedback.js";
import { type WidgetOptions, resolveOptions } from "./options.js";

/** The options of `init`. */
export interface InitOptions extends WidgetOptions {
  /**
   * The element, or the CSS selector of the element, that gets a search button.
   * Without it, `init` uses the `<relevan-search>` elements of the page, and adds
   * a floating button when the page has none.
   */
  container?: Element | string;
}

/** The widget that `init` started. */
export interface RelevanWidget {
  /** Opens the search modal, with an optional query. */
  open(query?: string): void;
  /** Closes the search modal. */
  close(): void;
  /**
   * Reports a goal that the reader reached after a search, such as a signup,
   * tied to the result that the reader picked. It resolves true when Relevan
   * took it, and never rejects.
   */
  reportConversion(conversion: Conversion): Promise<boolean>;
  /** Removes the buttons that `init` added, the shortcut, and the conversion listeners. */
  destroy(): void;
}

function defineElement(): void {
  if (customElements.get(ELEMENT_NAME) === undefined) {
    customElements.define(ELEMENT_NAME, RelevanSearchElement);
  }
}

function searchElements(): RelevanSearchElement[] {
  return [...document.querySelectorAll(ELEMENT_NAME)].filter(
    (node) => node instanceof RelevanSearchElement,
  );
}

function isTyping(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLInputElement ||
    target instanceof HTMLTextAreaElement ||
    target instanceof HTMLSelectElement ||
    (target instanceof HTMLElement && target.isContentEditable)
  );
}

function mountPoint(container: Element | string | undefined): Element | undefined {
  if (typeof container !== "string") {
    return container;
  }
  const found = document.querySelector(container) ?? undefined;
  if (found === undefined) {
    console.error(`Relevan: no element matches ${container}.`);
  }
  return found;
}

/**
 * Starts the widget for one index. The page needs nothing else: each pick of a
 * result sends a click with its queryId and position. Call it once per page.
 */
export function init(initOptions: InitOptions): RelevanWidget {
  const { container, ...widgetOptions } = initOptions;
  const options = resolveOptions(widgetOptions);
  const client = createRelevanSearchClient({
    apiBaseUrl: options.apiBaseUrl,
    orgSlug: options.orgSlug,
    indexName: options.indexName,
    publishableKey: options.publishableKey,
    integration: INTEGRATION,
    ...(options.fetch === undefined ? {} : { fetch: options.fetch }),
  });
  const context: WidgetContext = { options, client };
  setDefaultContext(context);
  defineElement();

  const added: Element[] = [];
  const target = mountPoint(container);
  if (target !== undefined || searchElements().length === 0) {
    const button = document.createElement(ELEMENT_NAME);
    if (target === undefined) {
      button.setAttribute("floating", "");
    }
    (target ?? document.body).append(button);
    added.push(button);
  }

  const first = () => searchElements()[0];

  function onShortcut(event: KeyboardEvent) {
    const commandK = event.key.toLowerCase() === "k" && (event.metaKey || event.ctrlKey);
    const slash = event.key === "/" && !isTyping(event.target);
    if ((commandK || slash) && !event.defaultPrevented) {
      event.preventDefault();
      first()?.open();
    }
  }

  const reportConversion = async (conversion: Conversion) =>
    sendConversion(
      {
        location: client.location,
        publishableKey: options.publishableKey,
        fetch: options.fetch ?? (async (input, request) => fetch(input, request)),
      },
      conversion,
    );

  /** A submit of a form, or a click on another element, with `data-relevan-conversion="<label>"`. */
  function onConversion(event: Event) {
    const source = event.target instanceof Element ? event.target : undefined;
    const marked = source?.closest("[data-relevan-conversion]");
    const label = marked?.getAttribute("data-relevan-conversion");
    const formEvent = event.type === "submit";
    if (!label || marked instanceof HTMLFormElement !== formEvent) {
      return;
    }
    void reportConversion({ label });
  }

  if (options.shortcut) {
    document.addEventListener("keydown", onShortcut);
  }
  document.addEventListener("submit", onConversion, true);
  document.addEventListener("click", onConversion, true);

  return {
    open: (query) => first()?.open(query),
    close: () => {
      for (const node of searchElements()) {
        node.close();
      }
    },
    reportConversion,
    destroy: () => {
      document.removeEventListener("keydown", onShortcut);
      document.removeEventListener("submit", onConversion, true);
      document.removeEventListener("click", onConversion, true);
      for (const node of added) {
        node.remove();
      }
      setDefaultContext(undefined);
    },
  };
}
