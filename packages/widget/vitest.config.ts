import { playwright } from "@vitest/browser-playwright";
import { defineConfig, mergeConfig } from "vitest/config";

import { sharedConfig } from "../../vitest.shared.ts";

export default mergeConfig(
  sharedConfig,
  defineConfig({
    // Scan the browser tests before the run. Otherwise Vite finds their
    // dependencies during the run, reloads the page, and a test can fail.
    optimizeDeps: {
      entries: ["src/**/*.browser.test.ts"],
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
        // `*.browser.test.ts` files run in real Chromium, as the widget runs on a reader's page.
        {
          extends: true,
          test: {
            name: "browser",
            include: ["src/**/*.browser.test.ts"],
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
