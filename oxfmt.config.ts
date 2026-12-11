import { defineConfig } from "oxfmt";

import ignorePatterns from "./config/oxlint/ignore-patterns.ts";

export default defineConfig({
  ignorePatterns,
  sortImports: {
    groups: [
      "type-import",
      ["value-builtin", "value-external"],
      "type-internal",
      "value-internal",
      ["type-parent", "type-sibling", "type-index"],
      ["value-parent", "value-sibling", "value-index"],
      "unknown",
    ],
  },
  sortPackageJson: {
    sortScripts: true,
  },
});
