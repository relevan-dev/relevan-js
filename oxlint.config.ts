import { defineConfig } from "oxlint";

import base from "./config/oxlint/base.ts";
import react from "./config/oxlint/react.ts";

export default defineConfig({
  ...base,
  ...react,
  plugins: [...(base.plugins ?? []), ...(react.plugins ?? [])],
  rules: { ...base.rules, ...react.rules },
  overrides: [
    ...(base.overrides ?? []),
    {
      files: ["scripts/**"],
      rules: {
        "import/no-nodejs-modules": "off", // the repository scripts run in Node and read and write files
      },
    },
    {
      files: ["packages/docusaurus/src/index.ts", "packages/docusaurus/src/index.test.ts"],
      rules: {
        "import/no-nodejs-modules": "off", // the plugin runs in Node during the Docusaurus build and writes the verification file
      },
    },
    {
      files: [
        "packages/docusaurus/src/index.ts",
        "packages/docusaurus/src/theme/**",
        "examples/docusaurus/*.config.ts",
        "examples/docusaurus/sidebars.ts",
      ],
      rules: {
        "import/no-default-export": "off", // Docusaurus loads a plugin, a theme component, a config, and the sidebars from the default export
      },
    },
    {
      files: ["examples/**"],
      rules: {
        "react/jsx-no-literals": "off", // the example apps show fixed English text and have no translations
      },
    },
    {
      files: ["packages/vue/**", "packages/nuxt/**", "examples/nuxt/**"],
      rules: {
        // Vue and Nuxt code: a `use` function is a Vue composable, so the React rules do not apply.
        "react-hooks/rules-of-hooks": "off",
        "react/hooks": "off",
        "react/todo": "off",
        "react/function-component-definition": "off",
      },
    },
    {
      files: ["examples/nuxt/**/*.vue"],
      rules: {
        "import/unambiguous": "off", // a Vue single-file component is a module, and its script block may export nothing
      },
    },
    {
      files: ["examples/nuxt/nuxt.config.ts", "examples/nuxt/server/**"],
      rules: {
        "import/no-default-export": "off", // Nuxt loads its config, and Nitro a server route, from the default export
      },
    },
    {
      files: ["examples/next/app/**", "examples/next-server/app/**", "examples/next-server/pages/**"],
      rules: {
        "import/no-default-export": "off", // Next.js loads a page and a layout from their default export
      },
    },
  ],
});
