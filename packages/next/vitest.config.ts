import { playwright } from "@vitest/browser-playwright";
import { defineConfig, mergeConfig } from "vitest/config";

import { sharedConfig } from "../../vitest.shared.ts";

export default mergeConfig(
  sharedConfig,
  defineConfig({
    // Scan the component tests before the run. Otherwise Vite finds their
    // dependencies during the run, reloads the page, and a test can fail.
    optimizeDeps: {
      entries: ["src/**/*.test.tsx"],
      include: ["react/jsx-dev-runtime"],
    },
    test: {
      projects: [
        {
          extends: true,
          resolve: {
            alias: { "server-only": `${import.meta.dirname}/src/test-stubs/server-only.ts` },
          },
          test: {
            name: "node",
            include: ["src/**/*.test.ts"],
          },
        },
        // Component tests run in real Chromium, as the code runs on a reader's page.
        {
          extends: true,
          resolve: {
            alias: { "next/link": `${import.meta.dirname}/src/test-stubs/next-link.tsx` },
          },
          test: {
            name: "browser",
            include: ["src/**/*.test.tsx"],
            browser: {
              enabled: true,
              provider: playwright(),
              headless: true,
              instances: [{ browser: "chromium" }],
            },
          },
        },
      ],
    },
  }),
);
