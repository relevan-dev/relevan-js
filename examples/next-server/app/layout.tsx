import type { ReactNode } from "react";

import { RelevanProvider } from "@relevan-dev/next";

// The provider names the route handler and the index for the components below
// it. Pass sessionCookie={false} when the reader declines cookies.
export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <RelevanProvider route="/api/relevan">{children}</RelevanProvider>
      </body>
    </html>
  );
}
