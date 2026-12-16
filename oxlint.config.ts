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
      files: ["examples/**"],
      rules: {
        "react/jsx-no-literals": "off", // the example apps show fixed English text and have no translations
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
