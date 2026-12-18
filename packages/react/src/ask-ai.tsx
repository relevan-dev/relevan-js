"use client";

import type { AskRating, AskResult, RelevanAskClient } from "@relevan-dev/client/ask";

import { type SubmitEvent, useId, useState } from "react";

import type { AskEntry } from "./ask-conversation.js";

import { type AskAiLabels, askAiLabels } from "./ask-labels.js";
import { AskTurnView } from "./ask-turn.js";
import { ASK_AI_CSS, RELEVAN_CLASS_NAMES, type RelevanTheme, themeStyle } from "./theme.js";
import { useRelevanAsk } from "./use-relevan-ask.js";

/** The longest question that the API takes. */
const MAX_QUESTION_LENGTH = 500;

const names = RELEVAN_CLASS_NAMES;

/** The props of `<AskAi>`. */
export interface AskAiProps {
  /** The client from `createRelevanAskClient`. Create it once, outside the render. */
  client: RelevanAskClient;
  /** Shows a thumbs up and a thumbs down under each answer. Defaults to true. */
  thumbs?: boolean;
  /** The most top results under a turn with no answer. Defaults to 5. */
  maxResults?: number;
  /** Keeps the conversation in `sessionStorage` for this tab. Defaults to true. */
  persist?: boolean;
  /** Called after the reader rates an answer, with whether the API took the rating. */
  onRate?: (entry: AskEntry, rating: AskRating, accepted: boolean) => void;
  /** The text of the panel. Each one overrides the English default. */
  labels?: Partial<AskAiLabels>;
  /** Sets the `--relevan-*` custom properties of the panel. */
  theme?: RelevanTheme;
  className?: string;
}

/**
 * An Ask AI panel: the reader asks a question about the site, and the answer
 * streams with numbered citations of the site's pages. The answer renders as
 * Markdown with no raw HTML. Each answer has a thumbs up and a thumbs down,
 * and a click on a cited page sends click feedback. The conversation stays in
 * `sessionStorage` for the tab, with no cookie.
 */
export function AskAi({
  client,
  thumbs = true,
  maxResults = 5,
  persist = true,
  onRate,
  labels: labelOverrides,
  theme,
  className,
}: AskAiProps) {
  const labels = askAiLabels(labelOverrides);
  const chat = useRelevanAsk({ client, persist, ...(onRate === undefined ? {} : { onRate }) });
  const [question, setQuestion] = useState("");
  const inputId = useId();

  function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (chat.isAnswering) {
      chat.stop();
    } else if (question.trim() !== "") {
      chat.ask(question);
      setQuestion("");
    }
  }

  function handleResultClick(result: AskResult) {
    chat.trackClick(result);
  }

  function handleReset() {
    chat.reset();
  }

  return (
    <section
      className={className === undefined ? names.ask : `${names.ask} ${className}`}
      style={themeStyle(theme)}
      aria-label={labels.title}
    >
      <style>{ASK_AI_CSS}</style>
      {chat.entries.length === 0 ? null : (
        <ol className={names.askLog} aria-live="polite" aria-busy={chat.isAnswering}>
          {chat.entries.map((entry) => (
            <AskTurnView
              key={entry.id}
              entry={entry}
              labels={labels}
              maxResults={maxResults}
              onRate={
                thumbs && chat.canRate(entry)
                  ? (rating) => {
                      chat.rate(entry.id, rating);
                    }
                  : undefined
              }
              onResultClick={handleResultClick}
            />
          ))}
        </ol>
      )}
      <form className={names.askForm} onSubmit={handleSubmit}>
        <label htmlFor={inputId} className={names.askVisuallyHidden}>
          {labels.placeholder}
        </label>
        <input
          id={inputId}
          className={names.askInput}
          type="text"
          value={question}
          maxLength={MAX_QUESTION_LENGTH}
          placeholder={labels.placeholder}
          autoComplete="off"
          onChange={(event) => {
            setQuestion(event.target.value);
          }}
        />
        <button
          className={names.askButton}
          type="submit"
          disabled={!chat.isAnswering && question.trim() === ""}
        >
          {chat.isAnswering ? labels.stop : labels.ask}
        </button>
      </form>
      {chat.entries.length === 0 ? null : (
        <button className={names.askReset} type="button" onClick={handleReset}>
          {labels.newConversation}
        </button>
      )}
    </section>
  );
}
