/** The text of `<AskAi>`. Pass any of them as `labels` to change or translate it. */
export interface AskAiLabels {
  /** The accessible name of the panel. */
  title: string;
  /** The accessible name and placeholder of the question field. */
  placeholder: string;
  ask: string;
  stop: string;
  newConversation: string;
  /** Shown before the first text of an answer. */
  thinking: string;
  /** The heading of the cited pages under an answer. */
  sources: string;
  /** The heading of the top results under a turn with no answer text. */
  results: string;
  /** Shown when the answer cites no page of the site. */
  noAnswer: string;
  /** The accessible name of the group of thumbs. */
  rate: string;
  rateUp: string;
  rateDown: string;
  /** Shown after a rating. */
  thanks: string;
  /** Shown when the reader stopped the answer. */
  stopped: string;
  /** The accessible name of a citation marker, with the number and the title of its page. */
  citation: (ref: number, title: string) => string;
  /** The text of each close reason. The API can add a reason; `closeReasonOther` covers one with no text here. */
  closeReasons: Record<string, string>;
  closeReasonOther: string;
  /** The text of an error of the request, by HTTP status. `errorOther` covers the rest. */
  errors: Record<number, string>;
  errorOther: string;
}

/** The English text of `<AskAi>`. */
export const DEFAULT_ASK_AI_LABELS: AskAiLabels = {
  title: "Ask AI",
  placeholder: "Ask a question",
  ask: "Ask",
  stop: "Stop",
  newConversation: "New conversation",
  thinking: "Thinking…",
  sources: "Sources",
  results: "Top results",
  noAnswer: "This site has no answer to that question. These pages may help.",
  rate: "Was this answer helpful?",
  rateUp: "Helpful",
  rateDown: "Not helpful",
  thanks: "Thanks for the feedback.",
  stopped: "You stopped the answer.",
  citation: (ref, title) =>
    title === "" ? `Source ${String(ref)}` : `Source ${String(ref)}: ${title}`,
  closeReasons: {
    daily_answer_cap: "AI answers have reached their limit for today. Here are the top results.",
    model_credentials: "AI answers are not available right now. Here are the top results.",
    model_error: "The answer could not be written. Here are the top results.",
    no_model: "AI answers are not set up for this site yet. Here are the top results.",
    turn_cap: "This conversation is at its limit. Start a new conversation to ask more.",
    client_closed: "The answer stopped.",
  },
  closeReasonOther: "No answer is available right now. Here are the top results.",
  errors: {
    400: "The question could not be sent. Try a shorter question.",
    402: "AI answers are not available right now.",
    403: "AI answers are not available on this page.",
    404: "AI answers are not available on this site.",
    429: "Too many questions. Wait a moment, then try again.",
  },
  errorOther: "Something went wrong. Try again.",
};

/** The labels with the given ones over the defaults. */
export function askAiLabels(labels: Partial<AskAiLabels> | undefined): AskAiLabels {
  return {
    ...DEFAULT_ASK_AI_LABELS,
    ...labels,
    closeReasons: { ...DEFAULT_ASK_AI_LABELS.closeReasons, ...labels?.closeReasons },
    errors: { ...DEFAULT_ASK_AI_LABELS.errors, ...labels?.errors },
  };
}
