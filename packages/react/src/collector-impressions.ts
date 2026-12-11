// Viewport impressions of the collector: which results the shopper saw.

/** A result shown in a search result list. */
export interface ImpressionEvent {
  /** The id of the product or document. */
  objectId: string;
  /** The queryId of the search that showed the result. */
  queryId: string;
  /** The 0-based position of the result in the search response. */
  position?: number;
}

/** The share of a result that must be in the viewport to count as seen. */
const VISIBLE_RATIO = 0.5;

/** The cleanup of an element that the tracker does not watch. */
function stopNothing(): void {
  // Nothing to stop.
}

/** Watches result elements and reports each result once per search when the shopper sees it. */
export interface ImpressionTracker {
  /** Watches one element. Returns the function that stops watching it. */
  observe(element: Element, event: ImpressionEvent): () => void;
  /** Stops watching every element. */
  disconnect(): void;
}

/**
 * Creates a tracker with one shared `IntersectionObserver`. A result counts as
 * seen when half of its element is in the viewport. `onImpression` runs once
 * per `objectId` and `queryId`, however often the result scrolls into view or
 * renders again.
 */
export function createImpressionTracker(
  onImpression: (event: ImpressionEvent) => void,
): ImpressionTracker {
  const watched = new Map<Element, ImpressionEvent>();
  const seen = new Set<string>();
  let observer: IntersectionObserver | undefined;

  const keyOf = (event: ImpressionEvent) => JSON.stringify([event.queryId, event.objectId]);

  function unobserve(element: Element) {
    watched.delete(element);
    observer?.unobserve(element);
  }

  function onEntries(entries: IntersectionObserverEntry[]) {
    for (const entry of entries) {
      const event = watched.get(entry.target);
      if (event === undefined || !entry.isIntersecting || entry.intersectionRatio < VISIBLE_RATIO) {
        continue;
      }
      // A result counts once, so its element needs no more watching.
      unobserve(entry.target);
      const key = keyOf(event);
      if (!seen.has(key)) {
        seen.add(key);
        onImpression(event);
      }
    }
  }

  return {
    observe(element, event) {
      if (typeof IntersectionObserver === "undefined" || seen.has(keyOf(event))) {
        return stopNothing;
      }
      observer ??= new IntersectionObserver(onEntries, { threshold: VISIBLE_RATIO });
      watched.set(element, event);
      observer.observe(element);
      return () => {
        if (watched.get(element) === event) {
          unobserve(element);
        }
      };
    },
    disconnect() {
      observer?.disconnect();
      observer = undefined;
      watched.clear();
    },
  };
}
