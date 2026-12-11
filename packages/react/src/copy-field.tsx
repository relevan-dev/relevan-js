"use client";

import { useState } from "react";

const TEXT = { copy: "Copy", copied: "Copied" } as const;

/** A read-only text field with a copy button, for a URL or a command. */
export function CopyField({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <>
      <input
        readOnly
        value={value}
        aria-label={label}
        onFocus={(event) => {
          event.currentTarget.select();
        }}
      />
      <button
        type="button"
        aria-label={`${copied ? TEXT.copied : TEXT.copy}: ${label}`}
        onClick={async () => {
          await navigator.clipboard.writeText(value);
          setCopied(true);
        }}
      >
        {copied ? TEXT.copied : TEXT.copy}
      </button>
    </>
  );
}
