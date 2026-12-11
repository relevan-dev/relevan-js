import { defineConfig } from "oxlint";

import base from "@relevan/oxlint/base";
import react from "@relevan/oxlint/react";

export default defineConfig({
  ...base,
  ...react,
  plugins: [...(base.plugins ?? []), ...(react.plugins ?? [])],
  rules: { ...base.rules, ...react.rules },
  overrides: [
    ...(base.overrides ?? []),
    {
      files: ["example/**"],
      rules: {
        "react/jsx-no-literals": "off", // the example app shows fixed English text and has no translations
      },
    },
    {
      files: ["example/next/app/**"],
      rules: {
        "import/no-default-export": "off", // Next.js loads a page and a layout from their default export
      },
    },
    {
      files: ["example/appsignal-live/run.ts", "example/appsignal-live/mock-api.ts"],
      rules: {
        "import/no-nodejs-modules": "off", // these scripts run in Node, not in the browser
      },
    },
  ],
});
