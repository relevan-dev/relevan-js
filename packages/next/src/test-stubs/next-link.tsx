// next/link needs the Next.js runtime. The component tests render a plain anchor in its place.
import type { AnchorHTMLAttributes } from "react";

// oxlint-disable-next-line import/no-default-export -- next/link has a default export
export default function Link(props: AnchorHTMLAttributes<HTMLAnchorElement>) {
  return <a {...props} />;
}
