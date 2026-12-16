// Builds the script-tag bundle of the widget: one self-running file, with the
// client and the styles inside, that a page loads from jsDelivr or its own host.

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
      entry: "src/script.ts",
      formats: ["iife"],
      name: "relevanWidget",
      fileName: () => "relevan-widget.js",
    },
  },
});
