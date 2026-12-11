// The collector keeps its state in `localStorage`, so every tab of the site
// shares it. A private window or a blocked storage throws on access. The state
// then lives in memory for this page. A full storage throws on write, and the
// write is lost.

const memory = new Map<string, string>();

function localStorageOrNull(): Storage | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

function canRead(): boolean {
  try {
    localStorageOrNull()?.getItem("relevan:probe");
    return true;
  } catch {
    return false;
  }
}

function readRaw(key: string): string | null {
  try {
    const storage = localStorageOrNull();
    if (storage !== null) {
      return storage.getItem(key);
    }
  } catch {
    // Read the memory copy below.
  }
  return memory.get(key) ?? null;
}

/** The parsed JSON at `key`, or `undefined` when it is missing or not JSON. */
export function readJson(key: string): unknown {
  const raw = readRaw(key);
  if (raw === null) {
    return undefined;
  }
  try {
    const value: unknown = JSON.parse(raw);
    return value;
  } catch {
    return undefined;
  }
}

/** Writes `value` as JSON at `key`, in memory when the storage refuses it. */
export function writeJson(key: string, value: unknown): void {
  const raw = JSON.stringify(value);
  try {
    const storage = localStorageOrNull();
    if (storage !== null) {
      storage.setItem(key, raw);
      return;
    }
  } catch {
    // A full storage loses the write. A blocked one keeps it in memory below.
    if (localStorageOrNull() !== null && canRead()) {
      return;
    }
  }
  memory.set(key, raw);
}

/** Every key that starts with `prefix`, in the storage and in memory. */
export function keysWithPrefix(prefix: string): string[] {
  const keys = new Set([...memory.keys()].filter((key) => key.startsWith(prefix)));
  try {
    const storage = localStorageOrNull();
    for (let index = 0; index < (storage?.length ?? 0); index += 1) {
      const key = storage?.key(index);
      if (key?.startsWith(prefix) === true) {
        keys.add(key);
      }
    }
  } catch {
    // A blocked storage holds no keys.
  }
  return [...keys];
}

/** Removes every key that starts with `prefix`, except the keys that start with `keepPrefix`. */
export function removeKeysWithPrefix(prefix: string, keepPrefix?: string): void {
  for (const key of keysWithPrefix(prefix)) {
    if (keepPrefix === undefined || !key.startsWith(keepPrefix)) {
      removeKey(key);
    }
  }
}

/** Removes `key` from the storage and from memory. */
export function removeKey(key: string): void {
  memory.delete(key);
  try {
    localStorageOrNull()?.removeItem(key);
  } catch {
    // A blocked storage holds no copy.
  }
}
