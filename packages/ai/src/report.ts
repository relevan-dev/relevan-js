// The feedback that the app reports: the results that an answer cites, a
// click of a person, and a conversion. None of these functions throws.

import type { RelevanServerClient } from "@relevan-dev/client/server";

import type { SearchMemory } from "./search-memory.js";
import type {
  AttributionSource,
  RelevanAIOptions,
  RelevanClickEvent,
  RelevanConversionEvent,
} from "./types.js";

import { type GenerationResult, citedResults } from "./citations.js";
import { type RelevanSearchOutput, searchOutputsInMessages } from "./search-output.js";
import { type FeedbackContext, LOG_PREFIX } from "./shared.js";

/** What the reporters share with the tools. */
export interface Reporting {
  client: () => RelevanServerClient;
  /** The index of an event, from the event, then the options, then `RELEVAN_INDEX`. */
  indexName: (named?: string) => string;
  /** `{ source }` when the options set one. */
  source: Pick<RelevanAIOptions, "source">;
  /** The recent searches of each session. */
  memory: SearchMemory;
}

function warn(action: string, error: unknown): void {
  console.warn(`${LOG_PREFIX} the ${action} was not reported:`, error);
}

/** The session and customer fields of a context, without undefined values. */
export function contextFields(context: FeedbackContext): FeedbackContext {
  return {
    ...(context.sessionId === undefined ? {} : { sessionId: context.sessionId }),
    ...(context.customerId === undefined ? {} : { customerId: context.customerId }),
  };
}

/** The last search in `outputs` that returned `objectId`. */
function findSearch(
  outputs: readonly RelevanSearchOutput[],
  objectId: string | undefined,
  index: string | undefined,
): { index: string; queryId: string; position: number } | undefined {
  if (objectId === undefined) {
    return undefined;
  }
  for (const output of outputs.toReversed()) {
    const hit = output.results.find((result) => result.id === objectId);
    if (hit && (index === undefined || output.index === index)) {
      return { index: output.index, queryId: output.queryId, position: hit.position };
    }
  }
  return undefined;
}

/** The index, the queryId, and the position of an event, from the event or from its messages. */
function attributed(
  event: AttributionSource & { objectId?: string },
  { indexName, memory }: Reporting,
) {
  const outputs = [...memory.recall(event.sessionId), ...searchOutputsInMessages(event.messages)];
  const found =
    event.queryId === undefined ? findSearch(outputs, event.objectId, event.index) : undefined;
  return {
    index: indexName(event.index ?? found?.index),
    queryId: event.queryId ?? found?.queryId,
    position: event.position ?? found?.position,
  };
}

/** The functions that report feedback for `createRelevanAI`. */
export function reporters(reporting: Reporting) {
  const { client, source } = reporting;
  async function reportConversion(event: RelevanConversionEvent): Promise<boolean> {
    try {
      const { index, queryId, position } = attributed(event, reporting);
      if (
        queryId === undefined &&
        event.sessionId === undefined &&
        event.customerId === undefined
      ) {
        throw new Error("the conversion has no search, session, or customer to tie it to");
      }
      await client().conversion(index, {
        ...(event.label === undefined ? {} : { label: event.label }),
        ...(event.objectId === undefined ? {} : { objectId: event.objectId }),
        ...(queryId === undefined ? {} : { queryId }),
        ...(queryId === undefined || position === undefined ? {} : { position }),
        ...contextFields(event),
        ...source,
      });
      return true;
    } catch (error) {
      warn("conversion", error);
      return false;
    }
  }

  async function reportClick(event: RelevanClickEvent): Promise<boolean> {
    try {
      const { index, queryId, position } = attributed(event, reporting);
      if (queryId === undefined || position === undefined) {
        throw new Error(
          `no search returned ${event.objectId}: pass queryId and position, or messages`,
        );
      }
      await client().click(index, {
        queryId,
        objectId: event.objectId,
        position,
        ...contextFields(event),
        ...source,
      });
      return true;
    } catch (error) {
      warn("click", error);
      return false;
    }
  }

  async function onEnd(result: GenerationResult): Promise<void> {
    try {
      const sent = await Promise.allSettled(
        citedResults(result).map(async (hit) =>
          client().feedback(hit.index, {
            actionName: "llm_judgment",
            queryId: hit.queryId,
            objectId: hit.id,
            position: hit.position,
            grade: 2,
            ...source,
          }),
        ),
      );
      for (const outcome of sent) {
        if (outcome.status === "rejected") {
          warn("judgment of a cited result", outcome.reason);
        }
      }
    } catch (error) {
      warn("judgment of the cited results", error);
    }
  }

  return { reportClick, reportConversion, onEnd };
}
