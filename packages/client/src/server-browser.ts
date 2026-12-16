// The `browser` export condition of `@relevan-dev/client/server` resolves to
// this file, so a bundle for the page gets no server code and fails at once.

import { BROWSER_IMPORT_MESSAGE } from "./server-guard.js";

throw new Error(BROWSER_IMPORT_MESSAGE);
