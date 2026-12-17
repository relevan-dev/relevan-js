// The route that the module adds at `relevan.route`, `/api/relevan/**` by default.

import { defineRelevanHandler } from "./utils.js";

// oxlint-disable-next-line import/no-default-export -- Nitro loads a server handler from its default export
export default defineRelevanHandler();
