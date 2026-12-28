"use client";

import type { AskRating, AskResult } from "@relevan-dev/client/ask";

import type { AskEntry } from "./ask-conversation.js";
import type { AskAiLabels } from "./ask-labels.js";
import type { MapAskUrl } from "./ask-links.js";

import { AskAnswer } from "./ask-answer.js";
import { AskResultList } from "./ask-result-list.js";
import { AskThumbs } from "./ask-thumbs.js";
import { RELEVAN_CLASS_NAMES } from "./theme.js";

const names = RELEVAN_CLASS_NAMES;

/** The note of a turn: why it has no answer, an error, or a stop. */
function noteOf(entry: AskEntry, labels: AskAiLabels): string | undefined {
  if (entry.errorStatus !== undefined) {
    return labels.errors[entry.errorStatus] ?? labels.errorOther;
  }
  if (entry.stopped === true) {
    return labels.stopped;
  }
  if (entry.turn.error !== undefined) {
    return labels.errorOther;
  }
  const { outcome, closeReason } = entry.turn.metadata;
  if (outcome === "no_answer") {
    return labels.noAnswer;
  }
  if (outcome !== "results_only") {
    return undefined;
  }
  return closeReason === undefined
    ? labels.closeReasonOther
    : (labels.closeReasons[closeReason] ?? labels.closeReasonOther);
}

/** The props of `<AskTurnView>`. */
export interface AskTurnViewProps {
  entry: AskEntry;
  labels: AskAiLabels;
  maxResults: number;
  /** Rates the answer, or undefined when the reader cannot rate it. */
  onRate: ((rating: AskRating) => void) | undefined;
  onResultClick: (result: AskResult) => void;
  mapUrl: MapAskUrl;
}

/** One question and its answer: the Markdown, a note, the sources or the top results, and the thumbs. */
export function AskTurnView({
  entry,
  labels,
  maxResults,
  onRate,
  onResultClick,
  mapUrl,
}: AskTurnViewProps) {
  const { turn } = entry;
  const note = noteOf(entry, labels);
  return (
    <li className={names.askTurn}>
      <p className={names.askQuestion}>{entry.question}</p>
      {!turn.done && turn.text === "" ? <p className={names.askNote}>{labels.thinking}</p> : null}
      {turn.text === "" ? null : (
        <AskAnswer
          turn={turn}
          onResultClick={onResultClick}
          citationLabel={labels.citation}
          mapUrl={mapUrl}
        />
      )}
      {note === undefined ? null : (
        <p className={names.askNote} role={entry.errorStatus === undefined ? undefined : "alert"}>
          {note}
        </p>
      )}
      {turn.citations.length > 0 ? (
        <AskResultList
          results={turn.citations}
          className={names.askSources}
          heading={labels.sources}
          onResultClick={onResultClick}
          mapUrl={mapUrl}
        />
      ) : (
        <AskResultList
          results={turn.results.slice(0, maxResults)}
          className={names.askResults}
          heading={labels.results}
          onResultClick={onResultClick}
          mapUrl={mapUrl}
        />
      )}
      {onRate === undefined ? null : (
        <AskThumbs rating={entry.rating} labels={labels} onRate={onRate} />
      )}
    </li>
  );
}
