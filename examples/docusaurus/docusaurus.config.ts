import type { Config } from "@docusaurus/types";

// The example reads the index from env vars, so it can point at any index:
// RELEVAN_API, RELEVAN_ORG, RELEVAN_INDEX, RELEVAN_KEY, and RELEVAN_VERIFICATION.
const env = process.env;

const config: Config = {
  title: "Example docs",
  url: "https://docs.example.com",
  baseUrl: "/",
  onBrokenLinks: "throw",
  i18n: { defaultLocale: "en", locales: ["en", "fr"] },
  presets: [
    [
      "classic",
      {
        docs: { sidebarPath: "./sidebars.ts" },
        blog: false,
      },
    ],
  ],
  themes: ["@relevan-dev/docusaurus"],
  themeConfig: {
    navbar: {
      title: "Example docs",
      items: [
        { type: "docsVersionDropdown", position: "right" },
        { type: "localeDropdown", position: "right" },
      ],
    },
    relevan: {
      apiBaseUrl: env["RELEVAN_API"] ?? "https://api.relevan.dev",
      orgSlug: env["RELEVAN_ORG"] ?? "example",
      indexName: env["RELEVAN_INDEX"] ?? "docs",
      publishableKey: env["RELEVAN_KEY"] ?? "relevan_pub_example",
      ...(env["RELEVAN_VERIFICATION"] === undefined
        ? {}
        : { verification: env["RELEVAN_VERIFICATION"] }),
    },
  },
};

export default config;
