"use client";

import type { AskRating } from "@relevan-dev/client/ask";

import type { AskAiLabels } from "./ask-labels.js";

import { RELEVAN_CLASS_NAMES } from "./theme.js";

const RATINGS = ["up", "down"] as const;

const THUMB_PATH =
  "M7 10v11H4a1 1 0 0 1-1-1v-9a1 1 0 0 1 1-1h3Zm0 0 4-8a3 3 0 0 1 3 3v4h5.5a2 2 0 0 1 2 2.3l-1.4 8A2 2 0 0 1 18.1 21H7";

const DOWN = { transform: "rotate(180deg)" };

/** The props of `<AskThumbs>`. */
export interface AskThumbsProps {
  rating: AskRating | undefined;
  labels: AskAiLabels;
  onRate: (rating: AskRating) => void;
}

/** A thumbs up and a thumbs down on an answer. The pressed one shows the reader's rating. */
export function AskThumbs({ rating, labels, onRate }: AskThumbsProps) {
  return (
    <div className={RELEVAN_CLASS_NAMES.askRating} role="group" aria-label={labels.rate}>
      {RATINGS.map((value) => (
        <button
          key={value}
          type="button"
          className={RELEVAN_CLASS_NAMES.askRatingButton}
          aria-label={value === "up" ? labels.rateUp : labels.rateDown}
          aria-pressed={rating === value}
          onClick={() => {
            onRate(value);
          }}
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            width="1em"
            height="1em"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            style={value === "down" ? DOWN : undefined}
          >
            <path d={THUMB_PATH} />
          </svg>
        </button>
      ))}
      {rating === undefined ? null : (
        <span className={RELEVAN_CLASS_NAMES.askNote} role="status">
          {labels.thanks}
        </span>
      )}
    </div>
  );
}
