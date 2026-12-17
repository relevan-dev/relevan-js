import {
  addComponent,
  addImports,
  addPlugin,
  addServerHandler,
  addServerImports,
  createResolver,
  defineNuxtModule,
} from "@nuxt/kit";

/** The options of the module, `relevan` in nuxt.config. None of them is secret. */
export interface ModuleOptions {
  /** The path of the route on the server. Defaults to `/api/relevan`. */
  route: string;
  /** The index that the route searches. `NUXT_RELEVAN_INDEX` or `RELEVAN_INDEX` replaces it at run time. */
  index?: string;
  /** More indexes that the page may name in a request. The page can name no other index. */
  indexes?: string[];
  /** Keep the session id in the first-party `relevan_sid` cookie. Defaults to true. */
  sessionCookie: boolean;
  /** Accept conversions that the page posts to `{route}/conversion`. Defaults to true. */
  conversions: boolean;
  /**
   * Add the route. Defaults to true. Turn it off to write the route yourself
   * with `defineRelevanHandler()`, such as to pass `customerId`.
   */
  serverHandler: boolean;
}

/** The components of `@relevan-dev/vue` that the module registers. */
const COMPONENTS = ["RelevanSearchBox", "RelevanResults", "RelevanResultLink"];

/** The composables of `@relevan-dev/vue` that the module imports by itself. */
const COMPOSABLES = ["useRelevanSearch", "useReportConversion", "useRelevanContext"];

/** The server utils that the module imports by itself in `server/`. */
const SERVER_UTILS = ["defineRelevanHandler", "reportConversion", "relevanSearch"];

/**
 * The Nuxt module of Relevan. It adds a server route that searches with the
 * secret key and reports each click and conversion from Nitro, registers the
 * components of `@relevan-dev/vue` on that route, and imports the composables
 * and the server utils.
 */
// oxlint-disable-next-line import/no-default-export -- Nuxt loads a module from its default export
export default defineNuxtModule<ModuleOptions>({
  meta: {
    name: "@relevan-dev/nuxt",
    configKey: "relevan",
    compatibility: { nuxt: ">=4.0.0" },
  },
  defaults: {
    route: "/api/relevan",
    sessionCookie: true,
    conversions: true,
    serverHandler: true,
  },
  setup(options, nuxt) {
    const resolver = createResolver(import.meta.url);
    const route = options.route.endsWith("/") ? options.route.slice(0, -1) : options.route;

    // The key, the org, and the API URL stay empty here, so a build never holds them.
    // Nuxt fills them at run time from NUXT_RELEVAN_API_KEY, NUXT_RELEVAN_ORG, and NUXT_RELEVAN_API_URL.
    nuxt.options.runtimeConfig["relevan"] = {
      apiKey: "",
      org: "",
      apiUrl: "",
      index: options.index ?? "",
      indexes: options.indexes ?? [],
      sessionCookie: options.sessionCookie,
      conversions: options.conversions,
    };
    nuxt.options.runtimeConfig.public["relevan"] = {
      route,
      sessionCookie: options.sessionCookie,
    };
    nuxt.options.build.transpile.push("@relevan-dev/vue");

    if (options.serverHandler) {
      addServerHandler({
        route: `${route}/**`,
        method: "post",
        handler: resolver.resolve("./runtime/server/handler"),
      });
    }
    addServerImports([
      ...SERVER_UTILS.map((name) => ({ name, from: resolver.resolve("./runtime/server/utils") })),
      { name: "useRelevanServer", from: resolver.resolve("./runtime/server/config") },
    ]);

    addPlugin(resolver.resolve("./runtime/plugin"));
    addImports([
      ...COMPOSABLES.map((name) => ({ name, from: "@relevan-dev/vue" })),
      { name: "useRelevanSessionCookie", from: resolver.resolve("./runtime/composables") },
    ]);
    for (const name of COMPONENTS) {
      addComponent({ name, export: name, filePath: "@relevan-dev/vue" });
    }
  },
});
