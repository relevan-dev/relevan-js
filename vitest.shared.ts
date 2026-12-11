import { defineConfig } from "vitest/config";

export const sharedConfig = defineConfig({
  test: {
    exclude: ["**/node_modules/**", "**/dist/**", "**/.next/**", "**/*.config.*"],
  },
});
