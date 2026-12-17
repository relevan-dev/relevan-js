// The callback handler that sends feedback by default: it follows each run
// tree from its root, keeps the Relevan results that the retriever and the
// search tool return in it, and the text that the models write. When the root
// run ends, it sends an `llm_judgment` for each result that the text cites.

import type { DocumentInterface } from "@langchain/core/documents";
import type { Generation, LLMResult } from "@langchain/core/outputs";
import type { ChainValues } from "@langchain/core/utils/types";

import { BaseCallbackHandler } from "@langchain/core/callbacks/base";

import { citedReferences } from "./citations.js";
import { type SearchReference, isRelevanDocument, referenceOf, referencesIn } from "./documents.js";
import { isRecord, warn } from "./shared.js";

/** The run trees that one handler follows at once. An older tree past it is dropped. */
const MAX_TREES = 1000;

interface Tree {
  runs: Set<string>;
  /** The results that the tree returned, in the order of the searches. */
  references: Map<string, SearchReference>;
  /** The text that each model run of the tree wrote. */
  texts: Map<string, string>;
}

/** Sends the judgments of the cited results. It never throws. */
export type ReportCited = (cited: readonly SearchReference[]) => Promise<void>;

/** The type of a LangChain message, from `_getType()` or `type`. */
function messageType(value: Record<string, unknown>): string | undefined {
  const getType = value["_getType"];
  if (typeof getType === "function") {
    const type: unknown = getType.call(value);
    return typeof type === "string" ? type : undefined;
  }
  return typeof value["type"] === "string" ? value["type"] : undefined;
}

/** The text of message content: a string, or the text parts of a list. */
function contentText(content: unknown): string {
  if (typeof content === "string") {
    return content;
  }
  if (Array.isArray(content)) {
    return content
      .map((part) => (isRecord(part) && typeof part["text"] === "string" ? part["text"] : ""))
      .join("\n");
  }
  return "";
}

/**
 * The text of a generation. A chat model, such as ChatAnthropic, may leave
 * `text` empty and put the text in the content blocks of its message.
 */
function generationText(generation: Generation): string {
  if (generation.text !== "") {
    return generation.text;
  }
  const message: unknown = "message" in generation ? generation.message : undefined;
  return isRecord(message) ? contentText(message["content"]) : "";
}

/**
 * The answer text in the output of a root run that ran no model this handler
 * saw: strings and the content of AI messages. Documents and other messages,
 * such as tool results, are not an answer.
 */
function answerText(value: unknown, depth = 0): string[] {
  if (depth > 6 || value === null || value === undefined) {
    return [];
  }
  if (typeof value === "string") {
    return [value];
  }
  if (Array.isArray(value)) {
    return value.flatMap((item) => answerText(item, depth + 1));
  }
  if (!isRecord(value) || isRelevanDocument(value) || "pageContent" in value) {
    return [];
  }
  const type = messageType(value);
  if (type !== undefined && "content" in value) {
    return type === "ai" ? [contentText(value["content"])] : [];
  }
  return Object.values(value).flatMap((item) => answerText(item, depth + 1));
}

/**
 * A LangChain callback handler that sends an `llm_judgment` for each Relevan
 * result that the answer of a chain or an agent cites, by its URL or by its id
 * in brackets. Pass it in the `callbacks` of the root run, or use
 * `withFeedback()` of `createRelevanLangChain`. One handler serves any
 * number of runs at once. A chain whose answer cites nothing sends nothing.
 */
export class RelevanFeedbackHandler extends BaseCallbackHandler {
  name = "relevan_feedback_handler";

  readonly #reportCited: ReportCited;
  readonly #treeOf = new Map<string, string>();
  readonly #trees = new Map<string, Tree>();

  constructor(reportCited: ReportCited) {
    super({ _awaitHandler: true });
    this.#reportCited = reportCited;
  }

  /** One handler keeps the state of every run, so LangChain shares it instead of copying it. */
  override copy(): this {
    return this;
  }

  /** The tree of a run that starts: the tree of its parent, else a new tree. */
  #start(runId: string, parentRunId: string | undefined): void {
    if (this.#treeOf.has(runId)) {
      return;
    }
    const parentTree = parentRunId === undefined ? undefined : this.#treeOf.get(parentRunId);
    const root = parentTree ?? runId;
    let tree = this.#trees.get(root);
    if (tree === undefined) {
      tree = { runs: new Set(), references: new Map(), texts: new Map() };
      this.#trees.set(root, tree);
      for (const oldest of this.#trees.keys()) {
        if (this.#trees.size <= MAX_TREES) {
          break;
        }
        this.#drop(oldest);
      }
    }
    tree.runs.add(runId);
    this.#treeOf.set(runId, root);
  }

  #tree(runId: string): Tree | undefined {
    const root = this.#treeOf.get(runId);
    return root === undefined ? undefined : this.#trees.get(root);
  }

  #drop(root: string): void {
    for (const runId of this.#trees.get(root)?.runs ?? []) {
      this.#treeOf.delete(runId);
    }
    this.#trees.delete(root);
  }

  #keep(runId: string, references: readonly SearchReference[]): void {
    const tree = this.#tree(runId);
    for (const reference of references) {
      const key = JSON.stringify([reference.queryId, reference.id]);
      tree?.references.delete(key);
      tree?.references.set(key, reference);
    }
  }

  /** Ends a run. At the end of a root run, it judges the cited results. */
  async #end(runId: string, outputs?: unknown): Promise<void> {
    const root = this.#treeOf.get(runId);
    const tree = root === undefined ? undefined : this.#trees.get(root);
    if (root !== runId || tree === undefined) {
      return;
    }
    this.#drop(root);
    if (tree.references.size === 0) {
      return;
    }
    try {
      const texts = tree.texts.size > 0 ? [...tree.texts.values()] : answerText(outputs);
      const cited = citedReferences(texts.join("\n"), [...tree.references.values()]);
      if (cited.length > 0) {
        await this.#reportCited(cited);
      }
    } catch (error) {
      warn("judgment of the cited results", error);
    }
  }

  /**
   * LangChain JS passes the parent run as the 4th argument, where its types
   * name `runType`, and its types name the 8th argument `parentRunId`. The
   * handler takes the one that names a run it follows.
   */
  // oxlint-disable-next-line eslint/max-params -- the signature of LangChain's callback
  override handleChainStart(
    _chain: unknown,
    _inputs: ChainValues,
    runId: string,
    fourth?: string,
    _tags?: string[],
    _metadata?: Record<string, unknown>,
    _runName?: string,
    parentRunId?: string,
  ): void {
    const parent = [fourth, parentRunId].find((id) => id !== undefined && this.#treeOf.has(id));
    this.#start(runId, parent);
  }

  override handleLLMStart(
    _llm: unknown,
    _prompts: string[],
    runId: string,
    parentRunId?: string,
  ): void {
    this.#start(runId, parentRunId);
  }

  override handleChatModelStart(
    _llm: unknown,
    _messages: unknown[][],
    runId: string,
    parentRunId?: string,
  ): void {
    this.#start(runId, parentRunId);
  }

  override handleToolStart(
    _tool: unknown,
    _input: string,
    runId: string,
    parentRunId?: string,
  ): void {
    this.#start(runId, parentRunId);
  }

  override handleRetrieverStart(
    _retriever: unknown,
    _query: string,
    runId: string,
    parentRunId?: string,
  ): void {
    this.#start(runId, parentRunId);
  }

  override async handleRetrieverEnd(documents: DocumentInterface[], runId: string): Promise<void> {
    this.#keep(runId, documents.filter(isRelevanDocument).map(referenceOf));
    await this.#end(runId);
  }

  override async handleToolEnd(output: unknown, runId: string): Promise<void> {
    this.#keep(runId, referencesIn(output));
    await this.#end(runId);
  }

  override async handleLLMEnd(output: LLMResult, runId: string): Promise<void> {
    const text = output.generations.flat().map(generationText).join("\n");
    this.#tree(runId)?.texts.set(runId, text);
    await this.#end(runId);
  }

  override async handleChainEnd(outputs: ChainValues, runId: string): Promise<void> {
    await this.#end(runId, outputs);
  }

  override handleChainError(_error: unknown, runId: string): void {
    if (this.#treeOf.get(runId) === runId) {
      this.#drop(runId);
    }
  }

  override handleLLMError(_error: unknown, runId: string): void {
    this.handleChainError(_error, runId);
  }

  override handleToolError(_error: unknown, runId: string): void {
    this.handleChainError(_error, runId);
  }

  override handleRetrieverError(_error: unknown, runId: string): void {
    this.handleChainError(_error, runId);
  }
}
