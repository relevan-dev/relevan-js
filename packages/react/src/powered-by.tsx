import { RELEVAN_CLASS_NAMES } from "./theme.js";

/** The "Powered by Relevan" mark. It takes the font and the color of its parent. */
export function PoweredByRelevan({ label = "Powered by Relevan" }: { label?: string }) {
  return (
    <a
      className={RELEVAN_CLASS_NAMES.poweredBy}
      href="https://relevan.dev"
      target="_blank"
      rel="noopener noreferrer"
    >
      {label}
    </a>
  );
}
