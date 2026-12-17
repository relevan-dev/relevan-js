import { defineConfig, mergeConfig } from "vitest/config";

import { sharedConfig } from "../../vitest.shared.ts";

export default mergeConfig(
  sharedConfig,
  defineConfig({
    resolve: {
      alias: { "#imports": `${import.meta.dirname}/src/test-stubs/imports.ts` },
    },
    test: {
      include: ["src/**/*.test.ts"],
    },
  }),
);
