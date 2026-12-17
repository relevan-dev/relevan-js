import type { Tool, ToolExecutionOptions } from "ai";

import type { RelevanAI, RelevanAIOptions, WithConversionOptions } from "./types.js";

import { lazyClient } from "./client.js";
import { type Reporting, contextFields, reporters } from "./report.js";
import { createSearchMemory } from "./search-memory.js";
import { createTools } from "./tools.js";

function isAsyncIterable<T>(value: AsyncIterable<T> | Awaited<T>): value is AsyncIterable<T> {
  return typeof value === "object" && value !== null && Symbol.asyncIterator in value;
}

/**
 * Creates Relevan tools and feedback for the Vercel AI SDK. The same tools
 * work in Mastra. Use it only in server code: it holds a secret API key.
 *
 * Feedback is on by default: the search tool keeps each queryId with its
 * results, `onEnd` reports the results that the answer cites, the feedback
 * tool lets the model judge each search, and `reportConversion` reports the
 * outcome in one line.
 */
export function createRelevanAI(options: RelevanAIOptions = {}): RelevanAI {
  const reporting: Reporting = {
    client: lazyClient(options),
    indexName: (named) => {
      const index = named ?? options.index ?? process.env["RELEVAN_INDEX"];
      if (!index) {
        throw new Error(
          "@relevan-dev/ai needs an index. Pass index to createRelevanAI(), or set RELEVAN_INDEX.",
        );
      }
      return index;
    },
    source: options.source === undefined ? {} : { source: options.source },
    memory: createSearchMemory(),
  };
  const { reportClick, reportConversion, onEnd } = reporters(reporting);

  function withConversion<INPUT, OUTPUT>(
    wrapped: Tool<INPUT, OUTPUT>,
    conversion: WithConversionOptions<INPUT, OUTPUT>,
  ) {
    const { execute } = wrapped;
    if (execute === undefined) {
      throw new Error("withConversion() needs a tool with an execute function.");
    }
    return {
      ...wrapped,
      execute: async (input: INPUT, executionOptions: ToolExecutionOptions<unknown>) => {
        const output = await execute(input, executionOptions);
        if (isAsyncIterable(output)) {
          throw new Error("withConversion() does not support a tool that streams its output.");
        }
        if (conversion.when === undefined || conversion.when(output)) {
          const objectId = conversion.objectId?.(input, output);
          await reportConversion({
            label: conversion.label,
            ...(objectId === undefined ? {} : { objectId }),
            ...(conversion.index === undefined ? {} : { index: conversion.index }),
            ...contextFields(conversion),
            messages: executionOptions.messages,
          });
        }
        return output;
      },
    };
  }

  return {
    get index() {
      return options.index ?? process.env["RELEVAN_INDEX"];
    },
    client: reporting.client,
    tools: (context) => createTools(options, reporting, context),
    onEnd,
    reportClick,
    reportConversion,
    withConversion,
  };
}
