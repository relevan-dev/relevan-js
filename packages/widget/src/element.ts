// The `<relevan-search>` element: a search button and a modal that searches as
// the reader types. Picking a result sends a click with the queryId and the
// position of the result, with no code on the page.

import {
  type RelevanSearchClient,
  type SearchResponse,
  isLongEnough,
  searchAsYouType,
} from "@relevan-dev/client";

import type { ResolvedOptions } from "./options.js";

import { rememberPick } from "./feedback.js";
import { type WidgetHit, widgetHits } from "./hits.js";
import { buildView, resultItem } from "./view.js";

/** The tag name of the element. */
export const ELEMENT_NAME = "relevan-search";

/** What an element needs to search: the resolved options and the client. */
export interface WidgetContext {
  options: ResolvedOptions;
  client: RelevanSearchClient;
}

/** The results on screen, with the queryId of the response they came from. */
interface ShownResults {
  queryId: string;
  hits: WidgetHit[];
  /** The query of the search, when it was a full search in mode `search`. */
  fullQuery?: string;
}

let defaultContext: WidgetContext | undefined;

/** Sets the context of every element that has none of its own. */
export function setDefaultContext(context: WidgetContext | undefined): void {
  defaultContext = context;
}

// A server render or a build step has no DOM. There the class extends
// `Object`, so the module loads, and only `init` in a browser defines the element.
const ElementBase =
  typeof HTMLElement === "undefined"
    ? // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the class is never constructed where there is no DOM
      (Object as unknown as typeof HTMLElement)
    : HTMLElement;

/** The search button and modal of the widget. */
export class RelevanSearchElement extends ElementBase {
  /** The context of this element. Defaults to the one of `init`. */
  context: WidgetContext | undefined;
  private readonly root: ShadowRoot;
  private dialog: HTMLDialogElement | undefined;
  private input: HTMLInputElement | undefined;
  private list: HTMLUListElement | undefined;
  private status: HTMLParagraphElement | undefined;
  private shown: ShownResults | undefined;
  private active = -1;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private controller: AbortController | undefined;

  constructor() {
    super();
    this.root = this.attachShadow({ mode: "open" });
  }

  connectedCallback(): void {
    if (this.dialog === undefined) {
      this.render();
    }
  }

  disconnectedCallback(): void {
    this.cancelSearch();
  }

  private get widget(): WidgetContext | undefined {
    return this.context ?? defaultContext;
  }

  /** Opens the modal, with an optional query. */
  open(query?: string): void {
    const { dialog, input } = this;
    if (dialog === undefined || input === undefined) {
      return;
    }
    if (!dialog.open) {
      dialog.showModal();
    }
    input.focus();
    if (query !== undefined) {
      input.value = query;
      this.schedule();
    }
  }

  /** Closes the modal. */
  close(): void {
    this.dialog?.close();
  }

  private render(): void {
    const view = buildView({
      placeholder: this.widget?.options.placeholder ?? "Search",
      shortcut: this.widget?.options.shortcut ?? true,
      modalOnly: this.hasAttribute("modal-only"),
    });
    const { style, trigger, dialog, input, close, list, status } = view;
    this.root.replaceChildren(style, trigger, dialog);
    Object.assign(this, { dialog, input, list, status });

    trigger.addEventListener("click", () => {
      this.open();
    });
    close.addEventListener("click", () => {
      this.close();
    });
    dialog.addEventListener("click", (event) => {
      // A click on the backdrop lands on the dialog itself.
      if (event.target === dialog) {
        this.close();
      }
    });
    input.addEventListener("input", () => {
      this.schedule();
    });
    input.addEventListener("keydown", (event) => {
      this.onKey(event);
    });
    list.addEventListener("click", (event) => {
      this.onLinkClick(event);
    });
    list.addEventListener("auxclick", (event) => {
      if (event.button === 1) {
        this.onLinkClick(event);
      }
    });
  }

  private cancelSearch(): void {
    clearTimeout(this.timer);
    this.controller?.abort();
  }

  private schedule(): void {
    this.cancelSearch();
    const query = this.input?.value.trim() ?? "";
    if (!isLongEnough(query, this.widget?.options.minQueryLength ?? 0)) {
      this.show(undefined, "");
      return;
    }
    this.timer = setTimeout(() => {
      void this.search(query, false);
    }, this.widget?.options.debounceMs ?? 0);
  }

  /** Runs a full search in mode `search` at once, as on Enter with no highlighted result. */
  private submit(query: string): void {
    this.cancelSearch();
    void this.search(query, true);
  }

  private async search(query: string, full: boolean): Promise<void> {
    const widget = this.widget;
    if (widget === undefined) {
      console.error("Relevan: call init() before the <relevan-search> element searches.");
      return;
    }
    const { options, client } = widget;
    const controller = new AbortController();
    this.controller = controller;
    const mode = full ? "search" : options.mode;
    let response: SearchResponse;
    try {
      response = await searchAsYouType(
        client,
        {
          query,
          size: options.size,
          ...(options.filters === undefined ? {} : { filters: options.filters }),
        },
        { mode, signal: controller.signal },
      );
    } catch {
      if (!controller.signal.aborted) {
        this.show(undefined, "Search is not available right now.");
      }
      return;
    }
    if (controller.signal.aborted) {
      return;
    }
    const hits = widgetHits(response.results, options.fields);
    this.show(
      {
        queryId: response.searchContext.queryId,
        hits,
        ...(mode === "search" ? { fullQuery: query } : {}),
      },
      hits.length === 0 ? `No results for “${query}”` : undefined,
    );
  }

  private show(results: ShownResults | undefined, message: string | undefined): void {
    const { list, status, input } = this;
    if (list === undefined || status === undefined || input === undefined) {
      return;
    }
    this.shown = results;
    this.active = -1;
    list.replaceChildren(...(results?.hits ?? []).map((hit, index) => resultItem(hit, index)));
    status.textContent = message ?? "";
    status.hidden = !message;
    input.setAttribute("aria-expanded", String((results?.hits.length ?? 0) > 0));
    input.removeAttribute("aria-activedescendant");
  }

  private setActive(index: number): void {
    const links = this.list?.querySelectorAll<HTMLAnchorElement>(".hit") ?? [];
    if (links.length === 0) {
      return;
    }
    this.active = (index + links.length) % links.length;
    for (const [position, link] of links.entries()) {
      link.setAttribute("aria-selected", String(position === this.active));
    }
    const current = links[this.active];
    current?.scrollIntoView({ block: "nearest" });
    if (current !== undefined) {
      this.input?.setAttribute("aria-activedescendant", current.id);
    }
  }

  private onKey(event: KeyboardEvent): void {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      this.setActive(this.active + (event.key === "ArrowDown" ? 1 : -1));
      return;
    }
    if (event.key !== "Enter" || event.isComposing) {
      return;
    }
    event.preventDefault();
    const query = this.input?.value.trim() ?? "";
    const full = this.shown?.fullQuery !== undefined && this.shown.fullQuery === query;
    if (this.active < 0 && !full) {
      if (query.length > 0) {
        this.submit(query);
      }
      return;
    }
    const hit = this.shown?.hits[Math.max(this.active, 0)];
    if (hit !== undefined) {
      this.pick(hit);
      const navigate =
        this.widget?.options.navigate ??
        ((url) => {
          window.location.assign(url);
        });
      navigate(hit.url);
    }
  }

  /** A click on a result link: the browser follows the link, and the widget sends the click. */
  private onLinkClick(event: MouseEvent): void {
    const link = event.composedPath().find((node) => node instanceof HTMLAnchorElement);
    const index = Number(link?.dataset["index"]);
    const hit = this.shown?.hits[index];
    if (hit !== undefined) {
      this.pick(hit);
      this.close();
    }
  }

  /** Sends the click on a result, with the queryId and the position of the response that showed it. */
  private pick(hit: WidgetHit): void {
    const widget = this.widget;
    const queryId = this.shown?.queryId;
    if (widget === undefined || queryId === undefined) {
      return;
    }
    const pick = { queryId, objectId: hit.objectId, position: hit.position };
    void widget.client.trackClick(pick);
    rememberPick(widget.client.location, pick);
  }
}
