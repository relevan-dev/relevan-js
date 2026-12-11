// Builds the script-tag bundle before the browser tests load it from `dist/`.

import { build } from "vite";

export async function setup(): Promise<void> {
  await build({
    configFile: `${import.meta.dirname}/vite.collector.config.ts`,
    logLevel: "warn",
  });
}
