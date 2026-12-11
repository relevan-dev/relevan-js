import { defineConfig } from "vite";

export default defineConfig({
  server: { port: 5173, strictPort: true },
  oxc: { jsx: { runtime: "automatic" } },
  build: {
    rolldownOptions: {
      onLog(level, log, handler) {
        // A single-page app has no server components, so a "use client" directive does nothing here.
        if (log.code === "MODULE_LEVEL_DIRECTIVE") {
          return;
        }
        handler(level, log);
      },
    },
  },
});
