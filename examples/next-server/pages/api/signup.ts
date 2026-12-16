import type { NextApiRequest, NextApiResponse } from "next";

import { reportConversion } from "@relevan-dev/next/server";

// An API route of the Pages Router. Outside the App Router, pass the Cookie
// header, so reportConversion finds the session of the reader.
export default async function handler(request: NextApiRequest, response: NextApiResponse) {
  // ...create the account here...
  const reported = await reportConversion(
    { label: "signup" },
    { cookieHeader: request.headers.cookie ?? null },
  );
  response.status(200).json({ reported });
}
