// The entry of the script-tag bundle, `dist/relevan-collector.js`. It reads the
// index from the data attributes of its own `<script>` tag, starts one
// collector, and puts it on `window.relevan`.

import { type RelevanCollector, createRelevanCollector } from "./collector.js";

declare global {
  interface Window {
    /** The collector that the Relevan script tag started. */
    relevan?: RelevanCollector;
  }
}

const DEFAULT_API_BASE_URL = "https://api.relevan.dev";

function start(script: HTMLOrSVGScriptElement | null): void {
  const data = script instanceof HTMLScriptElement ? script.dataset : {};
  const {
    relevanKey,
    relevanOrg,
    relevanIndex,
    relevanApi,
    relevanExperimentName,
    relevanExperimentArm,
  } = data;
  if (!relevanKey || !relevanOrg || !relevanIndex) {
    console.error(
      "Relevan: the script tag needs data-relevan-key, data-relevan-org, and data-relevan-index.",
    );
    return;
  }
  window.relevan ??= createRelevanCollector({
    apiBaseUrl: relevanApi ?? DEFAULT_API_BASE_URL,
    orgSlug: relevanOrg,
    indexName: relevanIndex,
    publishableKey: relevanKey,
    // An experiment needs both its name and its arm.
    ...(relevanExperimentName && relevanExperimentArm
      ? { experiment: { name: relevanExperimentName, arm: relevanExperimentArm } }
      : {}),
  });
}

// `currentScript` is set only while the script first runs.
start(document.currentScript);
