// The feedback that the app and the callback handler report. None of these
// functions throws: a failed report logs a warning and returns false.

import type { RelevanServerClient } from "@relevan-dev/client/server";

import type { SearchMemory } from "./search-memory.js";
import type {
  AttributionSource,
  RelevanClickEvent,
  RelevanConversionEvent,
  RelevanLangChainOptions,
  RelevanSearchJudgmentEvent,
} from "./types.js";

import {
  type RelevanDocument,
  type SearchReference,
  referenceOf,
  referencesIn,
} from "./documents.js";
import { contextFields, warn } from "./shared.js";

/** What the reporters share with the retriever and the tools. */
export interface Reporting {
  client: () => RelevanServerClient;
  /** The index of a request: the one named, then the options, then `RELEVAN_INDEX`. */
  indexName: (named?: string) => string;
  /** `{ source }` when the options set one. */
  source: Pick<RelevanLangChainOptions, "source">;
  /** The recent searches of each session. */
  memory: SearchMemory;
}

/** The last search among `references` that returned `objectId`. */
function findSearch(
  references: readonly SearchReference[],
  objectId: string | undefined,
  index: string | undefined,
): SearchReference | undefined {
  if (objectId === undefined) {
    return undefined;
  }
  return references.findLast(
    (reference) => reference.id === objectId && (index === undefined || reference.index === index),
  );
}

type Attributed = AttributionSource & { objectId?: string };

/** The event with the object, search, and session that its document gives. */
function withDocument<T extends Attributed & { document?: RelevanDocument }>(event: T): T {
  if (event.document === undefined) {
    return event;
  }
  const reference = referenceOf(event.document);
  const sameObject = event.objectId === undefined || event.objectId === reference.id;
  return {
    ...event,
    objectId: event.objectId ?? reference.id,
    index: event.index ?? reference.index,
    ...(sameObject && event.queryId === undefined
      ? { queryId: reference.queryId, position: event.position ?? reference.position }
      : {}),
    ...(event.sessionId === undefined && reference.sessionId !== undefined
      ? { sessionId: reference.sessionId }
      : {}),
  };
}

/** The index, the queryId, and the position of an event, from the event or where it points. */
function attributed(event: Attributed, { indexName, memory }: Reporting) {
  const references = [...memory.recall(event.sessionId), ...referencesIn(event.documents ?? [])];
  const found =
    event.queryId === undefined ? findSearch(references, event.objectId, event.index) : undefined;
  return {
    index: indexName(event.index ?? found?.index),
    queryId: event.queryId ?? found?.queryId,
    position: event.position ?? found?.position,
  };
}

async function reportSearchJudgment(
  event: RelevanSearchJudgmentEvent,
  { client, source }: Reporting,
): Promise<boolean> {
  try {
    const references = event.documents.map(referenceOf);
    const [first] = references;
    if (first === undefined) {
      throw new Error("the judgment has no documents");
    }
    if (references.some((reference) => reference.queryId !== first.queryId)) {
      throw new Error("the documents of one judgment must come from one search");
    }
    const grades = event.grades ?? {};
    const results = references
      .filter((reference) => grades[reference.id] !== undefined)
      .map((reference) => ({
        objectId: reference.id,
        grade: grades[reference.id] ?? 0,
        position: reference.position,
      }));
    await client().feedback(first.index, {
      actionName: "search_judgment",
      queryId: first.queryId,
      ...(event.grade === undefined ? {} : { grade: event.grade }),
      ...(results.length > 0 ? { results } : {}),
      ...(event.description === undefined ? {} : { description: event.description }),
      ...(first.sessionId === undefined ? {} : { sessionId: first.sessionId }),
      ...contextFields(event),
      ...source,
    });
    return true;
  } catch (error) {
    warn("search judgment", error);
    return false;
  }
}

/** Sends an `llm_judgment` of grade 2 for each result that an answer cites. */
async function reportCited(
  cited: readonly SearchReference[],
  { client, source }: Reporting,
): Promise<void> {
  const sent = await Promise.allSettled(
    cited.map(async (reference) =>
      client().feedback(reference.index, {
        actionName: "llm_judgment",
        queryId: reference.queryId,
        objectId: reference.id,
        position: reference.position,
        grade: 2,
        ...(reference.sessionId === undefined ? {} : { sessionId: reference.sessionId }),
        ...source,
      }),
    ),
  );
  for (const outcome of sent) {
    if (outcome.status === "rejected") {
      warn("judgment of a cited result", outcome.reason);
    }
  }
}

/** The functions that report feedback for `createRelevanLangChain`. */
export function reporters(reporting: Reporting) {
  const { client, source } = reporting;

  async function reportClick(input: RelevanClickEvent): Promise<boolean> {
    try {
      const event = withDocument(input);
      if (event.objectId === undefined) {
        throw new Error("the click has no objectId or document");
      }
      const { index, queryId, position } = attributed(event, reporting);
      if (queryId === undefined || position === undefined) {
        throw new Error(
          `no search returned ${event.objectId}: pass the document, or queryId and position, or documents`,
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

  async function reportConversion(input: RelevanConversionEvent): Promise<boolean> {
    try {
      const event = withDocument(input);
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

  return {
    reportClick,
    reportConversion,
    reportSearchJudgment: async (event: RelevanSearchJudgmentEvent) =>
      reportSearchJudgment(event, reporting),
    reportCited: async (cited: readonly SearchReference[]) => reportCited(cited, reporting),
  };
}
