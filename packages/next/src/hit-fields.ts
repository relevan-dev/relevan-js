import type { SearchHit } from "@relevan-dev/client";

/** The text of a document field, or undefined when it is not text. */
export function fieldText(hit: SearchHit, field: string | undefined): string | undefined {
  if (field === undefined) {
    return undefined;
  }
  const value = hit.document[field];
  return typeof value === "string" && value.length > 0 ? value : undefined;
}

/** The title of a hit: its title field, or its id. */
export function hitTitle(hit: SearchHit, titleField: string): string {
  return fieldText(hit, titleField) ?? hit.id;
}
