// The output of the search tool, and the code that finds it again in the
// result of a generation, in the AI SDK or in Mastra.

/** One result of the search tool, as the model sees it. */
export interface RelevanToolResult {
  /** The id of the document. Feedback names a result by this id. */
  id: string;
  /** The 0-based position of the result in the response. */
  position: number;
  /** The link of the result, when the document has one. The model cites it. */
  url?: string;
  /** The title of the result, when the document has one. */
  title?: string;
  /** The fields of the document, with long text cut short. */
  document: Record<string, unknown>;
  /** The matched passages of each field, when the search returns them. */
  highlights?: Record<string, string[]>;
}

/** The output of the search tool. The queryId stays with the results for feedback. */
export interface RelevanSearchOutput {
  /** The index that was searched. */
  index: string;
  /** The id of this search. Feedback on these results names it. */
  queryId: string;
  /** The number of documents that matched. */
  totalHits: number;
  results: RelevanToolResult[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isToolResult(value: unknown): value is RelevanToolResult {
  return (
    isRecord(value) &&
    typeof value["id"] === "string" &&
    typeof value["position"] === "number" &&
    (value["url"] === undefined || typeof value["url"] === "string")
  );
}

/** True when a value has the shape of the search tool output. */
export function isRelevanSearchOutput(value: unknown): value is RelevanSearchOutput {
  return (
    isRecord(value) &&
    typeof value["index"] === "string" &&
    typeof value["queryId"] === "string" &&
    Array.isArray(value["results"]) &&
    value["results"].every(isToolResult)
  );
}

/**
 * The output of one tool result part. The AI SDK puts it in `output`, Mastra
 * in `payload.result`, and a model message in `output.value`.
 */
function toolOutput(part: unknown): unknown {
  if (!isRecord(part)) {
    return undefined;
  }
  const payload = part["payload"];
  if (isRecord(payload) && "result" in payload) {
    return payload["result"];
  }
  const output = part["output"];
  if (isRecord(output) && output["type"] === "json" && "value" in output) {
    return output["value"];
  }
  return output;
}

/** The search tool outputs among tool result parts. */
export function searchOutputsOf(parts: readonly unknown[] | undefined): RelevanSearchOutput[] {
  return (parts ?? []).map(toolOutput).filter(isRelevanSearchOutput);
}

/**
 * The search tool outputs in a conversation, oldest first. It reads model
 * messages (the `content` of a `tool` message) and UI messages (the `parts`
 * of an assistant message, as `useChat` keeps them).
 */
export function searchOutputsInMessages(
  messages: readonly unknown[] | undefined,
): RelevanSearchOutput[] {
  const outputs: RelevanSearchOutput[] = [];
  for (const message of messages ?? []) {
    if (!isRecord(message)) {
      continue;
    }
    for (const key of ["content", "parts"]) {
      const parts = message[key];
      if (Array.isArray(parts)) {
        outputs.push(...searchOutputsOf(parts));
      }
    }
  }
  return outputs;
}
