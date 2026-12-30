import { type ReactNode, useCallback, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";

/** The class of the element around the modal while search is unavailable. */
export const UNAVAILABLE_CLASS = "relevan-search--unavailable";

const NO_RESULTS_SELECTOR = ".DocSearch-NoResults";

function noScreen(): null {
  return null;
}

/** The "no results" screen of the modal under `root`, while the modal shows it. */
function useNoResultsScreen(root: HTMLElement | null): Element | null {
  const subscribe = useCallback(
    (onChange: () => void) => {
      if (root === null) {
        return () => {
          // Nothing to watch.
        };
      }
      const observer = new MutationObserver(onChange);
      observer.observe(root, { childList: true, subtree: true });
      return () => {
        observer.disconnect();
      };
    },
    [root],
  );
  return useSyncExternalStore(
    subscribe,
    () => root?.querySelector(NO_RESULTS_SELECTOR) ?? null,
    noScreen,
  );
}

/**
 * The notice that search is unavailable. DocSearch shows its "no results"
 * screen for a search with no answer, so the notice goes inside that screen,
 * and the styles hide the "no results" text while `active` is set.
 */
export function UnavailableNotice(props: {
  root: HTMLElement | null;
  active: boolean;
  titleText: string;
  helpText: string;
}): ReactNode {
  const screen = useNoResultsScreen(props.active ? props.root : null);
  if (screen === null) {
    return null;
  }
  return createPortal(
    <div className="relevan-search-unavailable" role="alert">
      <p className="DocSearch-Title">{props.titleText}</p>
      <p className="DocSearch-Help">{props.helpText}</p>
    </div>,
    screen,
  );
}
