import { ATTRIBUTION_KEY_PREFIX } from "./collector-session.js";
import { readJson, writeJson } from "./collector-storage.js";

/** An entry older than this does not attribute an event to a search. */
const ATTRIBUTION_TTL_MS = 30 * 60 * 1000;

/** The most objects that one map keeps. The oldest go first. */
const MAX_ENTRIES = 200;

/** The search that led to an object. */
export interface Attribution {
  queryId: string;
  position?: number;
}

interface StoredAttribution {
  queryId: string;
  position?: number;
  at: number;
}

type AttributionMap = Record<string, StoredAttribution>;

function isStoredAttribution(value: unknown): value is StoredAttribution {
  return (
    typeof value === "object" &&
    value !== null &&
    "queryId" in value &&
    typeof value.queryId === "string" &&
    "at" in value &&
    typeof value.at === "number" &&
    (!("position" in value) || typeof value.position === "number")
  );
}

/**
 * The key of the map of one index in one session. Two indexes on one site share
 * the session, and can return the same object id from different searches.
 */
function mapKey(sessionId: string, indexKey: string): string {
  return `${ATTRIBUTION_KEY_PREFIX}${sessionId}:${indexKey}`;
}

function readMap(sessionId: string, indexKey: string, now: number): AttributionMap {
  const stored = readJson(mapKey(sessionId, indexKey));
  const map: AttributionMap = {};
  if (typeof stored !== "object" || stored === null) {
    return map;
  }
  for (const [objectId, entry] of Object.entries(stored)) {
    if (isStoredAttribution(entry) && now - entry.at <= ATTRIBUTION_TTL_MS) {
      map[objectId] = entry;
    }
  }
  return map;
}

/**
 * Ties each object to the search of the index that showed it, for 30 minutes.
 * `indexKey` names the organization and index of the collector.
 */
export function recordAttributions(
  sessionId: string,
  indexKey: string,
  objects: { objectId: string; attribution: Attribution }[],
  now: number,
): void {
  const map = readMap(sessionId, indexKey, now);
  for (const { objectId, attribution } of objects) {
    map[objectId] = { ...attribution, at: now };
  }
  // `toSorted` is ES2023, and the script-tag bundle runs on ES2020 browsers.
  const newest = Object.entries(map)
    .sort(([, left], [, right]) => right.at - left.at)
    .slice(0, MAX_ENTRIES);
  writeJson(mapKey(sessionId, indexKey), Object.fromEntries(newest));
}

/**
 * The search of the index that led to the object in this session, if it was
 * less than 30 minutes ago.
 */
export function findAttribution(
  sessionId: string,
  indexKey: string,
  objectId: string,
  now: number,
): Attribution | undefined {
  const entry = readMap(sessionId, indexKey, now)[objectId];
  if (entry === undefined) {
    return undefined;
  }
  return {
    queryId: entry.queryId,
    ...(entry.position === undefined ? {} : { position: entry.position }),
  };
}
