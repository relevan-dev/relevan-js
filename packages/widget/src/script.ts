// The entry of the script-tag bundle, `dist/relevan-widget.js`. It reads the
// options from the data attributes of its own `<script>` tag, starts the
// widget, and puts it on `window.RelevanWidget`.

import { readScriptOptions } from "./options.js";
import { type InitOptions, type RelevanWidget, init } from "./widget.js";

/** What the script tag puts on `window.RelevanWidget`. */
interface RelevanWidgetGlobal extends Partial<RelevanWidget> {
  /** Starts the widget, for a page whose script tag has no data attributes. */
  init: (options: InitOptions) => RelevanWidget;
}

declare global {
  interface Window {
    /** The widget that the Relevan script tag started. */
    RelevanWidget?: RelevanWidgetGlobal;
  }
}

function startOnce(options: InitOptions): RelevanWidget {
  const widget = init(options);
  window.RelevanWidget = { ...widget, init: startOnce };
  return widget;
}

function start(script: HTMLOrSVGScriptElement | null): void {
  if (window.RelevanWidget !== undefined) {
    return;
  }
  window.RelevanWidget = { init: startOnce };
  const data = script instanceof HTMLScriptElement ? script.dataset : {};
  const parsed = readScriptOptions(data);
  if (parsed === undefined) {
    if (data["relevanKey"] !== undefined || data["relevanOrg"] !== undefined) {
      console.error(
        "Relevan: the script tag needs data-relevan-key, data-relevan-org, and data-relevan-index.",
      );
    }
    return;
  }
  const options: InitOptions = {
    ...parsed.options,
    ...(parsed.mount === undefined ? {} : { container: parsed.mount }),
  };
  // A tag in the head runs before the body exists.
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => startOnce(options), { once: true });
  } else {
    startOnce(options);
  }
}

// `currentScript` is set only while the script first runs.
start(document.currentScript);
