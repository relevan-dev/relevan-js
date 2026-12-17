import { createRelevan } from "@relevan-dev/vue";

import { NuxtLink } from "#components";
import { defineNuxtPlugin, navigateTo, useRuntimeConfig } from "#imports";

import { useRelevanSessionCookie } from "./composables.js";

function publicRoute(): string | undefined {
  const config: unknown = useRuntimeConfig().public;
  if (typeof config !== "object" || config === null || !("relevan" in config)) {
    return undefined;
  }
  const relevan: unknown = config.relevan;
  return typeof relevan === "object" &&
    relevan !== null &&
    "route" in relevan &&
    typeof relevan.route === "string"
    ? relevan.route
    : undefined;
}

// oxlint-disable-next-line import/no-default-export -- Nuxt loads a plugin from its default export
export default defineNuxtPlugin({
  name: "relevan",
  setup(nuxtApp) {
    const route = publicRoute();
    const sessionCookie = useRelevanSessionCookie();
    nuxtApp.vueApp.use(
      createRelevan({
        ...(route === undefined ? {} : { route }),
        sessionCookie: () => sessionCookie.value,
        linkComponent: NuxtLink,
        navigate: (href) => {
          void navigateTo(href, { external: URL.canParse(href) });
        },
      }),
    );
  },
});
