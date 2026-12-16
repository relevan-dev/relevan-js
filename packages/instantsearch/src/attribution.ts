// Ties each shown result to the search that showed it, so that a click with no
// queryId and a later conversion find their search. It keeps the queryId and the
// position for 30 minutes in localStorage, which every tab of the site shares.

const STORAGE_KEY = "relevan:instantsearch:attribution";
const TTL_MS = 30 * 60 * 1000;
const MAX_ENTRIES = 200;

/** The search that showed a result. */
export interface Attribution {
  queryId: string;
  /** The 0-based position of the result across the pages of the search. */
  position: number;
}

interface StoredAttribution extends Attribution {
  at: number;
}

function storage(): Storage | undefined {
  try {
    return typeof localStorage === "undefined" ? undefined : localStorage;
  } catch {
    // A browser that blocks storage throws on access.
    return undefined;
  }
}

function isStored(value: unknown): value is StoredAttribution {
  return (
    typeof value === "object" &&
    value !== null &&
    "queryId" in value &&
    typeof value.queryId === "string" &&
    "position" in value &&
    typeof value.position === "number" &&
    "at" in value &&
    typeof value.at === "number"
  );
}

function entryKey(indexName: string, objectId: string): string {
  return `${indexName}\n${objectId}`;
}

/** An in-memory copy for a page with no storage. */
let memory: Record<string, StoredAttribution> = {};

function readAll(now: number): Record<string, StoredAttribution> {
  let stored: unknown = memory;
  try {
    const text = storage()?.getItem(STORAGE_KEY);
    if (text !== undefined && text !== null) {
      stored = JSON.parse(text);
    }
  } catch {
    // Unreadable storage starts empty.
  }
  const entries: Record<string, StoredAttribution> = {};
  if (typeof stored !== "object" || stored === null) {
    return entries;
  }
  for (const [key, entry] of Object.entries(stored)) {
    if (isStored(entry) && now - entry.at <= TTL_MS) {
      entries[key] = entry;
    }
  }
  return entries;
}

function writeAll(entries: Record<string, StoredAttribution>): void {
  // `toSorted` is ES2023, and the package supports older browsers.
  const newest = Object.entries(entries)
    .sort(([, left], [, right]) => right.at - left.at)
    .slice(0, MAX_ENTRIES);
  memory = Object.fromEntries(newest);
  try {
    storage()?.setItem(STORAGE_KEY, JSON.stringify(memory));
  } catch {
    // Full or blocked storage keeps the copy in memory.
  }
}

/** Records the search of each shown or clicked result of an index. */
export function recordAttributions(
  indexName: string,
  results: { objectId: string; attribution: Attribution }[],
): void {
  if (results.length === 0) {
    return;
  }
  const now = Date.now();
  const entries = readAll(now);
  for (const { objectId, attribution } of results) {
    entries[entryKey(indexName, objectId)] = { ...attribution, at: now };
  }
  writeAll(entries);
}

/** The search that showed the result in the last 30 minutes, if any. */
export function findAttribution(indexName: string, objectId: string): Attribution | undefined {
  const entry = readAll(Date.now())[entryKey(indexName, objectId)];
  return entry === undefined ? undefined : { queryId: entry.queryId, position: entry.position };
}
