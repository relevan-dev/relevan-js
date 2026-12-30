import { defineConfig } from "@playwright/test";

const PORT = 3456;

export default defineConfig({
  testDir: "tests",
  forbidOnly: Boolean(process.env["CI"]),
  reporter: process.env["CI"] ? "github" : "list",
  use: { baseURL: `http://localhost:${PORT}` },
  webServer: {
    command: `pnpm build && pnpm serve --port ${PORT} --no-open`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: !process.env["CI"],
    timeout: 180_000,
    env: { RELEVAN_VERIFICATION: "relevan-verify=example-token" },
  },
});
