import type { SearchOptions, SearchRequest, SearchResponse } from "@relevan-dev/client";

import { type Component, type InjectionKey, inject, provide } from "vue";

import type { ConversionEvent, ResultClickEvent } from "./shared.js";

import { createRelevanRouteClient } from "./route-client.js";

/** What the composables and the components need from a client. */
export interface RelevanVueClient {
  search(request: SearchRequest, options?: SearchOptions): Promise<SearchResponse>;
  /** Records a click on a result. It never rejects. */
  trackClick(event: ResultClickEvent): Promise<void>;
  /** Reports a conversion. A client with no server, on a publishable key, has none. */
  reportConversion?(event: ConversionEvent): Promise<boolean>;
}

/** The options of `createRelevan` and `provideRelevan`. */
export interface RelevanOptions {
  /** The path of the route on the app's server. Defaults to `/api/relevan`. */
  route?: string;
  /** The index, when the route serves more than one, or the index of the publishable key. */
  index?: string;
  /**
   * Keep the session id in the `relevan_sid` cookie of the route. Defaults to
   * true. Pass a function, such as `() => consent.value`, to follow a consent
   * banner: it is read on each request.
   */
  sessionCookie?: boolean | (() => boolean);
  /**
   * The client of an index, in place of the route. With no server, pass
   * `publishableClient({...})`: the clicks then count less, and a conversion
   * cannot be reported.
   */
  client?: (index: string | undefined) => RelevanVueClient;
  /** The component of result links, such as `RouterLink` or `NuxtLink`. It gets `to`. Defaults to an `<a>` with `href`. */
  linkComponent?: Component;
  /** Opens a link when the reader picks a suggestion with the keyboard. Defaults to `window.location.assign`. */
  navigate?: (href: string) => void;
  /** The fetch function. Defaults to the global `fetch`. */
  fetch?: typeof fetch;
}

/** What `createRelevan` and `provideRelevan` give the components. */
export interface RelevanContext {
  /** The client for an index, or for the default index. The same index gives the same client. */
  clientFor(index?: string): RelevanVueClient;
  linkComponent: Component | undefined;
  navigate: (href: string) => void;
}

/** The injection key of the Relevan context. */
export const RELEVAN_CONTEXT: InjectionKey<RelevanContext> = Symbol("relevan");

function newClient(options: RelevanOptions, index: string | undefined): RelevanVueClient {
  if (options.client !== undefined) {
    return options.client(index);
  }
  return createRelevanRouteClient({
    ...(options.route === undefined ? {} : { route: options.route }),
    ...(index === undefined ? {} : { index }),
    ...(options.sessionCookie === undefined ? {} : { sessionCookie: options.sessionCookie }),
    ...(options.fetch === undefined ? {} : { fetch: options.fetch }),
  });
}

function defaultNavigate(href: string) {
  window.location.assign(href);
}

/** The context of a set of options. */
export function relevanContext(options: RelevanOptions = {}): RelevanContext {
  const clients = new Map<string | undefined, RelevanVueClient>();
  return {
    clientFor(index) {
      const resolved = index ?? options.index;
      let client = clients.get(resolved);
      if (client === undefined) {
        client = newClient(options, resolved);
        clients.set(resolved, client);
      }
      return client;
    },
    linkComponent: options.linkComponent,
    navigate: options.navigate ?? defaultNavigate,
  };
}

let defaultContext: RelevanContext | undefined;

/** The context of the app, or with no `createRelevan`, of the default route `/api/relevan`. */
export function useRelevanContext(): RelevanContext {
  const provided = inject(RELEVAN_CONTEXT, undefined);
  if (provided !== undefined) {
    return provided;
  }
  defaultContext ??= relevanContext();
  return defaultContext;
}

/** Sets the options of the Relevan components inside the calling component. */
export function provideRelevan(options: RelevanOptions): RelevanContext {
  const context = relevanContext(options);
  provide(RELEVAN_CONTEXT, context);
  return context;
}
