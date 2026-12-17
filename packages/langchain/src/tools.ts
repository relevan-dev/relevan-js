// The search tool and the feedback tool of an agent, such as a LangGraph
// agent or `createAgent` of LangChain.

import { type ToolRunnableConfig, tool } from "@langchain/core/tools";
import { RelevanError, type SearchJudgmentResult } from "@relevan-dev/client/server";
import { z } from "zod";

import type { Reporting } from "./report.js";
import type { RelevanLangChainOptions } from "./types.js";

import {
  type RelevanDocument,
  type RelevanSearchToolOutput,
  type SearchReference,
  referenceOf,
} from "./documents.js";
import { MAX_K, checkedK, search } from "./search.js";
import { type FeedbackContext, contextFields, sessionOf } from "./shared.js";

/** The name of the search tool. */
export const SEARCH_TOOL_NAME = "relevan_search";
/** The name of the feedback tool. */
export const FEEDBACK_TOOL_NAME = "relevan_feedback";

/** The longest text of one result that the model sees, in characters. */
const MAX_CONTENT_LENGTH = 2000;
/** The searches that one feedback tool keeps, to check the ids that the model grades. */
const MAX_KEPT_SEARCHES = 1000;

/** The options of the search tool. */
export interface RelevanToolOptions
  extends
    FeedbackContext,
    Pick<
      RelevanLangChainOptions,
      "k" | "filters" | "partition" | "contentFields" | "urlField" | "titleField"
    > {
  /** The description that the model reads. Defaults to one that asks the model to cite each result it uses. */
  description?: string;
}

const gradeSchema = z.union([z.literal(0), z.literal(1), z.literal(2)]);

const feedbackSchema = z.object({
  queryId: z
    .string()
    .min(1)
    .describe(`The queryId of the ${SEARCH_TOOL_NAME} output that you judge.`),
  grade: gradeSchema.describe(
    "How well the whole search served the user: 0 not at all, 1 in part, 2 well.",
  ),
  results: z
    .array(z.object({ id: z.string().min(1), grade: gradeSchema }))
    .max(100)
    .optional()
    .describe(
      "Optional grades of single results of that search: 0 not useful, 1 a little useful, 2 very useful.",
    ),
  description: z
    .string()
    .min(1)
    .max(2000)
    .optional()
    .describe(
      "What the user wanted, and why the results did or did not match it. Leave out personal data that the user did not need to share.",
    ),
});

const FEEDBACK_DESCRIPTION = `Report to the search engine how well one ${SEARCH_TOOL_NAME} served the user. Call it once for each queryId, after you have used the results or decided that they did not help. Relevan learns from it which results to rank first.`;

function searchDescription(index: string | undefined): string {
  const name = index === undefined ? "the" : `the "${index}"`;
  return `Search ${name} index with Relevan. Returns the best results with a queryId. Cite each result that you use in the answer: link its url, or write its id in brackets, such as [doc-12].`;
}

function cut(text: string): string {
  return text.length > MAX_CONTENT_LENGTH ? `${text.slice(0, MAX_CONTENT_LENGTH)}…` : text;
}

function toolOutput(result: {
  index: string;
  queryId: string;
  totalHits: number;
  documents: RelevanDocument[];
}): RelevanSearchToolOutput {
  return {
    index: result.index,
    queryId: result.queryId,
    totalHits: result.totalHits,
    results: result.documents.map(({ metadata, pageContent }) => ({
      id: metadata.id,
      position: metadata.position,
      ...(metadata.url === undefined ? {} : { url: metadata.url }),
      ...(metadata.title === undefined ? {} : { title: metadata.title }),
      content: cut(pageContent),
    })),
  };
}

/** A small map of the recent searches of the tools, by queryId. */
function createSearchLog() {
  const searches = new Map<string, SearchReference[]>();
  return {
    add(queryId: string, references: SearchReference[]) {
      searches.set(queryId, references);
      for (const oldest of searches.keys()) {
        if (searches.size <= MAX_KEPT_SEARCHES) {
          break;
        }
        searches.delete(oldest);
      }
    },
    get: (queryId: string) => searches.get(queryId),
  };
}

/**
 * The graded results of a judgment, with their positions. A result that the
 * search did not return is left out, as the API refuses the whole judgment
 * for it. When the search is not known here, the grades go as they are.
 */
function gradedResults(
  graded: readonly { id: string; grade: 0 | 1 | 2 }[] | undefined,
  references: readonly SearchReference[] | undefined,
): SearchJudgmentResult[] {
  const judged: SearchJudgmentResult[] = [];
  for (const { id, grade } of graded ?? []) {
    if (references === undefined) {
      judged.push({ objectId: id, grade });
      continue;
    }
    const hit = references.find((reference) => reference.id === id);
    if (hit) {
      judged.push({ objectId: id, grade, position: hit.position });
    }
  }
  return judged;
}

/** The search tool and the feedback tool, sharing the searches that the feedback tool checks. */
export function createTools(
  options: RelevanLangChainOptions,
  reporting: Reporting,
  toolOptions: RelevanToolOptions = {},
) {
  const k = checkedK(options.k);
  const log = createSearchLog();
  const { client, indexName, source } = reporting;

  const searchTool = tool(
    async (input, config: ToolRunnableConfig): Promise<[string, RelevanDocument[]]> => {
      const sessionId = sessionOf(toolOptions.sessionId, config);
      const result = await search(
        input.query,
        {
          k: Math.min(input.k ?? k, k),
          context: contextFields({
            ...(sessionId === undefined ? {} : { sessionId }),
            ...(toolOptions.customerId === undefined ? {} : { customerId: toolOptions.customerId }),
          }),
          signal: config.signal,
        },
        options,
        reporting,
      );
      log.add(result.queryId, result.documents.map(referenceOf));
      return [JSON.stringify(toolOutput(result)), result.documents];
    },
    {
      name: SEARCH_TOOL_NAME,
      description: toolOptions.description ?? searchDescription(options.index),
      schema: z.object({
        query: z.string().min(1).describe("The search query: the words of the information need."),
        k: z
          .number()
          .int()
          .min(1)
          .max(MAX_K)
          .optional()
          .describe("How many results to return. Leave it out for the default."),
      }),
      responseFormat: "content_and_artifact",
    },
  );

  const feedbackTool = tool(
    async (input, config: ToolRunnableConfig): Promise<string> => {
      const references = log.get(input.queryId);
      const results = gradedResults(input.results, references);
      const sessionId = sessionOf(toolOptions.sessionId, config) ?? references?.[0]?.sessionId;
      try {
        await client().feedback(
          references?.[0]?.index ?? indexName(),
          {
            actionName: "search_judgment",
            queryId: input.queryId,
            grade: input.grade,
            ...(results.length > 0 ? { results } : {}),
            ...(input.description === undefined ? {} : { description: input.description }),
            ...(sessionId === undefined ? {} : { sessionId }),
            ...(toolOptions.customerId === undefined ? {} : { customerId: toolOptions.customerId }),
            ...source,
          },
          config.signal ? { signal: config.signal } : {},
        );
        return "Thank you. Relevan recorded the judgment.";
      } catch (error) {
        if (error instanceof RelevanError && error.status === 409) {
          return "This search was judged already. Judge each queryId once.";
        }
        if (error instanceof RelevanError && error.status === 400) {
          return `Relevan refused the judgment: ${error.message}`;
        }
        throw error;
      }
    },
    { name: FEEDBACK_TOOL_NAME, description: FEEDBACK_DESCRIPTION, schema: feedbackSchema },
  );

  return { searchTool, feedbackTool };
}
