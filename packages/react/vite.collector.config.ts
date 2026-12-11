// Builds the script-tag bundle of the collector: one self-running file that a
// page loads from jsDelivr or from its own host.

import { defineConfig } from "vite";

export default defineConfig({
  root: import.meta.dirname,
  publicDir: false,
  build: {
    outDir: "dist",
    // `tsc` writes the module build to the same folder.
    emptyOutDir: false,
    target: "es2020",
    lib: {
      entry: "src/collector-script.ts",
      formats: ["iife"],
      name: "relevanCollector",
      fileName: () => "relevan-collector.js",
    },
  },
});
