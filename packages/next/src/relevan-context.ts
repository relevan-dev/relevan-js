"use client";

import { createContext } from "react";

import type { RelevanRouteClientOptions } from "./route-client.js";

/** The route options of the nearest \`<RelevanProvider>\`. */
export const RelevanContext = createContext<RelevanRouteClientOptions | undefined>(undefined);
