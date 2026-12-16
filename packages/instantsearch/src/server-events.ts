import type { WireFeedbackEvent } from "./feedback.js";

/** The most feedback events of one request. */
const MAX_EVENTS = 20;
const MAX_ID_LENGTH = 512;
const MAX_LABEL_LENGTH = 200;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function id(value: unknown, max = MAX_ID_LENGTH): string | undefined {
  return typeof value === "string" && value.length > 0 && value.length <= max ? value : undefined;
}

function position(value: unknown): number | undefined {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 ? value : undefined;
}

function readEvent(value: unknown): WireFeedbackEvent | undefined {
  if (!isRecord(value)) {
    return undefined;
  }
  const queryId = id(value["queryId"], 200);
  const objectId = id(value["objectId"]);
  const rank = position(value["position"]);
  if (value["actionName"] === "click") {
    return queryId === undefined || objectId === undefined || rank === undefined
      ? undefined
      : { actionName: "click", queryId, objectId, position: rank };
  }
  if (value["actionName"] !== "conversion") {
    return undefined;
  }
  const label = id(value["label"], MAX_LABEL_LENGTH);
  return {
    actionName: "conversion",
    ...(queryId === undefined ? {} : { queryId }),
    ...(objectId === undefined ? {} : { objectId }),
    ...(rank === undefined ? {} : { position: rank }),
    ...(label === undefined ? {} : { label }),
  };
}

/** The valid feedback events of a request body, at most 20. */
export function readFeedbackEvents(value: unknown): WireFeedbackEvent[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.slice(0, MAX_EVENTS).flatMap((event: unknown) => readEvent(event) ?? []);
}
