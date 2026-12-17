import type { App, Directive } from "vue";

import {
  RELEVAN_CONTEXT,
  type RelevanContext,
  type RelevanOptions,
  relevanContext,
} from "./context.js";

/** The value of `v-relevan-click`: the result that the element shows. */
export interface RelevanClickValue {
  /** The queryId of the search that returned the result. */
  queryId: string;
  /** The id of the result. */
  objectId: string;
  /** The 0-based position of the result in the response. */
  position: number;
  /** The session id of the search, from `searchContext.sessionId`. */
  sessionId?: string;
  /** The index, when the route serves more than one. */
  index?: string;
}

/** The app plugin of `createRelevan`. */
export interface RelevanPlugin {
  install(app: App): void;
  /** The context that the plugin provides, for code outside the components. */
  readonly context: RelevanContext;
}

/**
 * The directive `v-relevan-click`: a click on the element reports a click on
 * the result of its value. Use it on result markup of your own.
 */
export function createRelevanClickDirective(
  context: RelevanContext,
): Directive<HTMLElement, RelevanClickValue | undefined> {
  const values = new WeakMap<HTMLElement, RelevanClickValue | undefined>();
  const listeners = new WeakMap<HTMLElement, () => void>();
  return {
    mounted(element, binding) {
      values.set(element, binding.value);
      const listener = () => {
        const value = values.get(element);
        if (value === undefined) {
          return;
        }
        const { index, ...click } = value;
        void context.clientFor(index).trackClick(click);
      };
      listeners.set(element, listener);
      element.addEventListener("click", listener);
    },
    updated(element, binding) {
      values.set(element, binding.value);
    },
    unmounted(element) {
      const listener = listeners.get(element);
      if (listener !== undefined) {
        element.removeEventListener("click", listener);
      }
      values.delete(element);
      listeners.delete(element);
    },
  };
}

/**
 * The plugin of an app: `app.use(createRelevan())`. With no options, the
 * components search and report feedback through the route `/api/relevan` of
 * the app's server. It also registers `v-relevan-click`.
 */
export function createRelevan(options: RelevanOptions = {}): RelevanPlugin {
  const context = relevanContext(options);
  return {
    context,
    install(app) {
      app.provide(RELEVAN_CONTEXT, context);
      app.directive("relevan-click", createRelevanClickDirective(context));
    },
  };
}
