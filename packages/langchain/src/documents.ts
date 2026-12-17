// The LangChain Documents of a Relevan search, and the search references that
// feedback reads from them. The metadata keys match the Python retriever of
// `langchain-relevan`, so the two read the same way.

import type { SearchResponse } from "@relevan-dev/client/server";

import { Document, type DocumentInterface } from "@langchain/core/documents";

import { isRecord } from "./shared.js";

/** The metadata of a Document that the Relevan retriever or search tool returns. */
export interface RelevanDocumentMetadata {
  /** The id of the document in the index. Feedback names a result by it. */
  id: string;
  score: number | null;
  /** The 0-based position of the result in the response. */
  position: number;
  explanation: string;
  matched_fields: string[];
  matched_terms: string[];
  /** The id of the search. Feedback on this result names it. It is an opaque string: never parse it. */
  query_id: string;
  /** The session of the search. */
  session_id: string;
  /** The index that was searched. */
  index: string;
  /** The organization of the index. */
  org_id: string;
  /** Every field of the document. */
  fields: Record<string, unknown>;
  /** The title of the document, when it has one. */
  title?: string;
  /** The link of the document, when it has one. An answer can cite it. */
  url?: string;
}

/** A Document of a Relevan search. */
export type RelevanDocument = Document<RelevanDocumentMetadata>;

/** How a hit becomes a Document. */
export interface DocumentOptions {
  /** The document fields to put in `pageContent`, in order. Defaults to the title field first, then every other field. */
  contentFields?: string[];
  /** The field that holds the link of a document. Defaults to the first of `url`, `link`, `href`, `permalink`, and `path`. */
  urlField?: string;
  /** The field that holds the title. Defaults to the title field of the index, then `title`, then `name`. */
  titleField?: string;
}

/** One result of one search: what feedback on the result needs. */
export interface SearchReference {
  index: string;
  queryId: string;
  id: string;
  position: number;
  url?: string;
  sessionId?: string;
}

const URL_FIELDS = ["url", "link", "href", "permalink", "path"];
const TITLE_FIELDS = ["title", "name"];

function firstField(document: Record<string, unknown>, fields: string[]): string | undefined {
  return fields.find((field) => {
    const value = document[field];
    return typeof value === "string" && value.length > 0;
  });
}

function text(value: unknown): string {
  return typeof value === "string" ? value : JSON.stringify(value);
}

function pageContent(
  fields: Record<string, unknown>,
  titleField: string | undefined,
  contentFields: string[] | undefined,
): string {
  let keys: string[];
  if (contentFields === undefined) {
    keys = Object.keys(fields);
    if (titleField !== undefined && titleField in fields) {
      keys = [titleField, ...keys.filter((key) => key !== titleField)];
    }
  } else {
    keys = contentFields.filter((key) => key in fields);
  }
  return keys.map((key) => `${key}: ${text(fields[key])}`).join("\n");
}

/** The Documents of a search response, in the order of the results. */
export function toDocuments(
  response: SearchResponse,
  target: { index: string; orgId: string },
  options: DocumentOptions,
): RelevanDocument[] {
  const context = response.searchContext;
  const indexTitleField =
    typeof context["titleField"] === "string" ? context["titleField"] : undefined;
  return response.results.map((hit, position) => {
    const fields = hit.document;
    const titleField =
      options.titleField ??
      (indexTitleField !== undefined && indexTitleField in fields
        ? indexTitleField
        : firstField(fields, TITLE_FIELDS));
    const urlField = options.urlField ?? firstField(fields, URL_FIELDS);
    const title = titleField === undefined ? undefined : fields[titleField];
    const url = urlField === undefined ? undefined : fields[urlField];
    const metadata: RelevanDocumentMetadata = {
      id: hit.id,
      score: hit.score,
      position,
      explanation: hit.explanation,
      matched_fields: [...hit.matchedFields],
      matched_terms: [...hit.matchedTerms],
      query_id: context.queryId,
      session_id: context.sessionId,
      index: target.index,
      org_id: target.orgId,
      fields,
      ...(typeof title === "string" && title !== "" ? { title } : {}),
      ...(typeof url === "string" && url !== "" ? { url } : {}),
    };
    return new Document({
      id: hit.id,
      pageContent: pageContent(fields, titleField, options.contentFields),
      metadata,
    });
  });
}

/** True when a Document came from a Relevan search, so feedback can name its result. */
export function isRelevanDocument(value: unknown): value is RelevanDocument {
  if (!isRecord(value) || !isRecord(value["metadata"])) {
    return false;
  }
  const metadata = value["metadata"];
  return (
    typeof metadata["id"] === "string" &&
    typeof metadata["query_id"] === "string" &&
    typeof metadata["position"] === "number" &&
    typeof metadata["index"] === "string"
  );
}

/** The search reference of a Relevan Document. */
export function referenceOf(document: RelevanDocument): SearchReference {
  const { metadata } = document;
  return {
    index: metadata.index,
    queryId: metadata.query_id,
    id: metadata.id,
    position: metadata.position,
    ...(typeof metadata.url === "string" ? { url: metadata.url } : {}),
    ...(typeof metadata.session_id === "string" && metadata.session_id !== ""
      ? { sessionId: metadata.session_id }
      : {}),
  };
}

/** The output that the search tool gives the model, as JSON text. */
export interface RelevanSearchToolOutput {
  index: string;
  /** The id of this search. Feedback on these results names it. */
  queryId: string;
  totalHits: number;
  results: {
    id: string;
    position: number;
    url?: string;
    title?: string;
    content: string;
  }[];
}

function isSearchToolOutput(value: unknown): value is RelevanSearchToolOutput {
  return (
    isRecord(value) &&
    typeof value["index"] === "string" &&
    typeof value["queryId"] === "string" &&
    Array.isArray(value["results"]) &&
    value["results"].every(
      (result) =>
        isRecord(result) &&
        typeof result["id"] === "string" &&
        typeof result["position"] === "number",
    )
  );
}

function parsedJson(value: string): unknown {
  try {
    return JSON.parse(value);
  } catch {
    return undefined;
  }
}

/**
 * The search references in a value: Relevan Documents, arrays of them, a
 * ToolMessage of the search tool (its artifact, else its JSON content), or a
 * list of messages, such as the `messages` of an agent state.
 */
export function referencesIn(value: unknown, depth = 0): SearchReference[] {
  if (depth > 3 || value === null || value === undefined) {
    return [];
  }
  if (isRelevanDocument(value)) {
    return [referenceOf(value)];
  }
  if (Array.isArray(value)) {
    return value.flatMap((item) => referencesIn(item, depth + 1));
  }
  if (typeof value === "string") {
    const parsed = value.startsWith("{") ? parsedJson(value) : undefined;
    return isSearchToolOutput(parsed) ? referencesOfOutput(parsed) : [];
  }
  if (!isRecord(value)) {
    return [];
  }
  if (isSearchToolOutput(value)) {
    return referencesOfOutput(value);
  }
  const fromArtifact = referencesIn(value["artifact"], depth + 1);
  if (fromArtifact.length > 0) {
    return fromArtifact;
  }
  return typeof value["content"] === "string" ? referencesIn(value["content"], depth + 1) : [];
}

function referencesOfOutput(output: RelevanSearchToolOutput): SearchReference[] {
  return output.results.map((result) => ({
    index: output.index,
    queryId: output.queryId,
    id: result.id,
    position: result.position,
    ...(typeof result.url === "string" ? { url: result.url } : {}),
  }));
}

/** True for the Documents of a list that came from Relevan, typed. */
export function relevanDocuments(documents: readonly DocumentInterface[]): RelevanDocument[] {
  return documents.filter(isRelevanDocument);
}
