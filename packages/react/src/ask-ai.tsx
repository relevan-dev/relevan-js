"use client";

import type { AskRating, AskResult, RelevanAskClient } from "@relevan-dev/client/ask";

import { type SubmitEvent, useEffect, useId, useRef, useState } from "react";

import type { AskEntry } from "./ask-conversation.js";

import { type AskAiLabels, askAiLabels } from "./ask-labels.js";
import { keepUrl, type MapAskUrl } from "./ask-links.js";
import { AskTurnView } from "./ask-turn.js";
import { ASK_AI_CSS, RELEVAN_CLASS_NAMES, type RelevanTheme, themeStyle } from "./theme.js";
import { type UseRelevanAskResult, useRelevanAsk } from "./use-relevan-ask.js";

/** The longest question that the API takes. */
const MAX_QUESTION_LENGTH = 500;

const names = RELEVAN_CLASS_NAMES;

/** The props of `<AskAi>`. */
export interface AskAiProps {
  /** The client from `createRelevanAskClient`. Create it once, outside the render. */
  client: RelevanAskClient;
  /**
   * A question that the panel asks when it mounts, such as the query of a
   * search page. The panel asks it once, after it restores the conversation of
   * the tab, and not when the last question of that conversation is the same,
   * so a reload does not ask it again.
   */
  initialQuestion?: string;
  /** Shows a thumbs up and a thumbs down under each answer. Defaults to true. */
  thumbs?: boolean;
  /** The most top results under a turn with no answer. Defaults to 5. */
  maxResults?: number;
  /**
   * Gives the `href` of a link to a page, from the absolute URL of the page.
   * Pass it when the index stores the URLs of another host, such as the
   * production URLs on a dev or preview site. Defaults to the URL as it is.
   */
  mapUrl?: MapAskUrl;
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
 * Asks `initialQuestion` once, after the hook restores the conversation of the
 * tab in its first effect, so the question joins that conversation. It does not
 * ask it when the last question of the conversation is the same.
 */
function useInitialQuestion(chat: UseRelevanAskResult, initialQuestion: string | undefined) {
  const [restored, setRestored] = useState(false);
  const asked = useRef(false);

  useEffect(() => {
    // oxlint-disable-next-line react/set-state-in-effect -- the initial question waits for the conversation that the hook restores after hydration
    setRestored(true);
  }, []);

  const { ask, entries } = chat;
  useEffect(() => {
    if (!restored || asked.current) {
      return;
    }
    asked.current = true;
    const text = initialQuestion?.trim().slice(0, MAX_QUESTION_LENGTH) ?? "";
    if (text !== "" && entries.at(-1)?.question !== text) {
      ask(text);
    }
  }, [restored, initialQuestion, ask, entries]);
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
  initialQuestion,
  thumbs = true,
  maxResults = 5,
  mapUrl = keepUrl,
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
  useInitialQuestion(chat, initialQuestion);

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
              mapUrl={mapUrl}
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
