// The search tool and the feedback tool of one request.

import { RelevanError, type SearchJudgmentResult } from "@relevan-dev/client/server";
import { tool } from "ai";
import { z } from "zod";

import type { Reporting } from "./report.js";
import type { RelevanSearchOutput } from "./search-output.js";
import type { FeedbackContext } from "./shared.js";
import type {
  RelevanAIOptions,
  RelevanFeedbackInput,
  RelevanFeedbackOutput,
  RelevanTools,
} from "./types.js";

import { toolResult } from "./results.js";

const DEFAULT_SIZE = 5;
const MAX_SIZE = 50;

const gradeSchema = z.union([z.literal(0), z.literal(1), z.literal(2)]);

const feedbackInputSchema = z.object({
  queryId: z.string().min(1).describe("The queryId of the relevanSearch output that you judge."),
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

const FEEDBACK_DESCRIPTION =
  "Report to the search engine how well one relevanSearch served the user. Call it once for each queryId, after you have used the results or decided that they did not help. Relevan learns from it which results to rank first.";

function searchDescription(index: string | undefined): string {
  const name = index === undefined ? "the" : `the "${index}"`;
  return `Search ${name} index with Relevan. Returns the best results with a queryId. Cite each result that you use in the answer: link its url, or write its id in brackets, such as [doc-12].`;
}

/**
 * The graded results of a judgment, with their positions. A result that the
 * search did not return is left out, as the API refuses the whole judgment
 * for it. When the search ran in another request, the grades go as they are.
 */
function gradedResults(
  graded: RelevanFeedbackInput["results"],
  search: RelevanSearchOutput | undefined,
): SearchJudgmentResult[] {
  const judged: SearchJudgmentResult[] = [];
  for (const { id, grade } of graded ?? []) {
    if (search === undefined) {
      judged.push({ objectId: id, grade });
      continue;
    }
    const hit = search.results.find((result) => result.id === id);
    if (hit) {
      judged.push({ objectId: id, grade, position: hit.position });
    }
  }
  return judged;
}

export function createTools(
  options: RelevanAIOptions,
  { client, indexName, source, memory }: Reporting,
  context: FeedbackContext = {},
): RelevanTools {
  let sessionId = context.sessionId;
  const searched = new Map<string, RelevanSearchOutput>();

  const relevanSearch = tool({
    description: options.description ?? searchDescription(options.index),
    inputSchema: z.object({
      query: z.string().min(1).describe("The search query: the words of the information need."),
      size: z
        .number()
        .int()
        .min(1)
        .max(MAX_SIZE)
        .optional()
        .describe("How many results to return. Leave it out for the default."),
    }),
    execute: async ({ query, size }, { abortSignal }): Promise<RelevanSearchOutput> => {
      const index = indexName();
      const response = await client().search(
        index,
        {
          query,
          size: Math.min(size ?? options.size ?? DEFAULT_SIZE, options.size ?? MAX_SIZE),
          ...(options.filters ? { filters: options.filters } : {}),
          ...(options.partition === undefined ? {} : { partition: options.partition }),
          ...(sessionId === undefined ? {} : { sessionId }),
          ...(context.customerId === undefined ? {} : { customerId: context.customerId }),
        },
        abortSignal ? { signal: abortSignal } : {},
      );
      sessionId ??= response.searchContext.sessionId;
      const output: RelevanSearchOutput = {
        index,
        queryId: response.searchContext.queryId,
        totalHits: response.searchContext.totalHits,
        results: response.results.map((hit, position) => toolResult(hit, position, options)),
      };
      searched.set(output.queryId, output);
      memory.remember(sessionId, output);
      return output;
    },
  });

  const relevanFeedback = tool({
    description: FEEDBACK_DESCRIPTION,
    inputSchema: feedbackInputSchema,
    execute: async (input, { abortSignal }): Promise<RelevanFeedbackOutput> => {
      const search = searched.get(input.queryId);
      const results = gradedResults(input.results, search);
      try {
        await client().feedback(
          search?.index ?? indexName(),
          {
            actionName: "search_judgment",
            queryId: input.queryId,
            grade: input.grade,
            ...(results.length > 0 ? { results } : {}),
            ...(input.description === undefined ? {} : { description: input.description }),
            ...(sessionId === undefined ? {} : { sessionId }),
            ...(context.customerId === undefined ? {} : { customerId: context.customerId }),
            ...source,
          },
          abortSignal ? { signal: abortSignal } : {},
        );
        return { recorded: true, message: "Thank you. Relevan recorded the judgment." };
      } catch (error) {
        if (error instanceof RelevanError && error.status === 409) {
          return {
            recorded: false,
            message: "This search was judged already. Judge each queryId once.",
          };
        }
        if (error instanceof RelevanError && error.status === 400) {
          return { recorded: false, message: `Relevan refused the judgment: ${error.message}` };
        }
        throw error;
      }
    },
  });

  return { relevanSearch, relevanFeedback };
}
