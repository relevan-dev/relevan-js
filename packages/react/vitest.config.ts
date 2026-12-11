import { playwright } from "@vitest/browser-playwright";
import { defineConfig, mergeConfig } from "vitest/config";

import { sharedConfig } from "../../vitest.shared";

export default mergeConfig(
  sharedConfig,
  defineConfig({
    // Scan the component tests before the run. Otherwise Vite finds their
    // dependencies during the run, reloads the page, and a test can fail.
    optimizeDeps: {
      entries: ["src/**/*.test.tsx", "src/**/*.browser.test.ts"],
      include: ["react/jsx-dev-runtime"],
    },
    test: {
      projects: [
        {
          extends: true,
          test: {
            name: "node",
            include: ["src/**/*.test.ts"],
            exclude: ["src/**/*.browser.test.ts"],
          },
        },
        // Component tests and `*.browser.test.ts` files run in real Chromium,
        // as the code runs on a reader's page.
        {
          extends: true,
          test: {
            name: "browser",
            include: ["src/**/*.test.tsx", "src/**/*.browser.test.ts"],
            // The script-tag test loads the built bundle.
            globalSetup: ["./vitest.global-setup.ts"],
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
