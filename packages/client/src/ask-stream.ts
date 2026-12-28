import type { AskResult, AskTurn, AskTurnMetadata } from "./ask-types.js";

// A reader of the AI SDK UI message stream (SSE, `x-vercel-ai-ui-message-stream: v1`)
// that the Ask AI route sends. It keeps the parts that Relevan sends and
// ignores the rest, so a new part type of the API breaks nothing.

/** One part of the stream, as JSON. */
export type AskStreamPart = { type: string } & Record<string, unknown>;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** The URL when it is an absolute http or https URL, else null. */
export function httpUrlOrNull(value: unknown): string | null {
  if (typeof value !== "string") {
    return null;
  }
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:" ? url.href : null;
  } catch {
    return null;
  }
}

function askResultOf(value: unknown): AskResult | undefined {
  if (!isRecord(value)) {
    return undefined;
  }
  const { ref, objectId, queryId, position, title, indexName, source } = value;
  if (
    typeof ref !== "number" ||
    typeof objectId !== "string" ||
    typeof queryId !== "string" ||
    typeof position !== "number"
  ) {
    return undefined;
  }
  return {
    ref,
    objectId,
    queryId,
    position,
    url: httpUrlOrNull(value["url"]),
    title: typeof title === "string" ? title : "",
    ...(typeof indexName === "string" && indexName !== "" ? { indexName } : {}),
    ...(typeof source === "string" && source !== "" ? { source } : {}),
  };
}

function askResultsOf(value: unknown): AskResult[] {
  return Array.isArray(value)
    ? value.flatMap((item) => {
        const result = askResultOf(item);
        return result === undefined ? [] : [result];
      })
    : [];
}

const METADATA_KEYS = ["conversationId", "turnId", "sessionId", "outcome", "closeReason"] as const;

function metadataOf(value: unknown): AskTurnMetadata {
  const metadata: AskTurnMetadata = {};
  if (isRecord(value)) {
    for (const key of METADATA_KEYS) {
      const item = value[key];
      if (typeof item === "string") {
        Object.assign(metadata, { [key]: item });
      }
    }
  }
  return metadata;
}

/** A turn with nothing in it yet. */
export function emptyAskTurn(requestId?: string): AskTurn {
  return {
    text: "",
    citations: [],
    results: [],
    metadata: {},
    ...(requestId === undefined ? {} : { requestId }),
    done: false,
  };
}

/** The turn after one part of the stream. It returns a new object and leaves `turn` as it is. */
export function applyAskPart(turn: AskTurn, part: AskStreamPart): AskTurn {
  switch (part.type) {
    case "start":
    case "message-metadata":
      return { ...turn, metadata: { ...turn.metadata, ...metadataOf(part["messageMetadata"]) } };
    case "text-delta":
      return typeof part["delta"] === "string"
        ? { ...turn, text: turn.text + part["delta"] }
        : turn;
    case "data-relevan-citations":
      return { ...turn, citations: askResultsOf(part["data"]) };
    case "data-relevan-results":
      return { ...turn, results: askResultsOf(part["data"]) };
    case "finish":
      return {
        ...turn,
        metadata: { ...turn.metadata, ...metadataOf(part["messageMetadata"]) },
        done: true,
      };
    case "error":
      return {
        ...turn,
        error: typeof part["errorText"] === "string" ? part["errorText"] : "error",
        done: true,
      };
    default:
      return turn;
  }
}

/** The part of one SSE event, or undefined for a comment, `[DONE]`, or a body that is not a JSON part. */
function partOfEvent(event: string): AskStreamPart | undefined {
  const data = event
    .split(/\r?\n/)
    .filter((line) => line.startsWith("data:"))
    .map((line) => line.slice(line.startsWith("data: ") ? 6 : 5))
    .join("\n");
  if (data === "" || data === "[DONE]") {
    return undefined;
  }
  try {
    const part: unknown = JSON.parse(data);
    const type = isRecord(part) ? part["type"] : undefined;
    return isRecord(part) && typeof type === "string" ? { ...part, type } : undefined;
  } catch {
    return undefined;
  }
}

const EVENT_SEPARATOR = /\r?\n\r?\n/;

/** Reads the parts of a UI message stream, in order. */
export async function* readAskStream(
  body: ReadableStream<Uint8Array>,
): AsyncGenerator<AskStreamPart> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let finished = false;
  try {
    for (;;) {
      // oxlint-disable-next-line no-await-in-loop -- a stream gives its chunks one at a time, in order
      const { done, value } = await reader.read();
      if (done) {
        finished = true;
        buffer += decoder.decode();
        break;
      }
      buffer += decoder.decode(value, { stream: true });
      let separator = EVENT_SEPARATOR.exec(buffer);
      while (separator !== null) {
        const part = partOfEvent(buffer.slice(0, separator.index));
        buffer = buffer.slice(separator.index + separator[0].length);
        if (part !== undefined) {
          yield part;
        }
        separator = EVENT_SEPARATOR.exec(buffer);
      }
    }
    const last = partOfEvent(buffer);
    if (last !== undefined) {
      yield last;
    }
  } finally {
    if (!finished) {
      // The caller stopped reading: close the response.
      await reader.cancel().catch(() => undefined);
    }
    reader.releaseLock();
  }
}
