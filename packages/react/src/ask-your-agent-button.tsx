"use client";

import { useId, useMemo, useRef, useState } from "react";

import type { RelevanCollector } from "./collector.js";
import type { PublicIndexLocation } from "./urls.js";

import {
  AGENT_PROVIDERS,
  type AgentProvider,
  buildAgentLink,
  buildAgentPrompt,
} from "./ask-your-agent.js";
import { readStoredSessionId } from "./client.js";
import { McpConnectItem } from "./mcp-connect.js";
import { PoweredByRelevan } from "./powered-by.js";
import { ASK_AGENT_CSS, RELEVAN_CLASS_NAMES, type RelevanTheme, themeStyle } from "./theme.js";

/** The props of `<AskYourAgent>`. */
export interface AskYourAgentProps extends PublicIndexLocation {
  /** The question of the reader, for example the current search query. The button is off while it is empty. */
  question: string;
  /** The name of the site in the prompt. */
  siteName?: string;
  /**
   * The search session of the reader. Defaults to the session of `collector`, or
   * without one, to the session that the Relevan client keeps.
   */
  sessionId?: string;
  /** The behavior event collector of the page. The agent search then joins its session. */
  collector?: RelevanCollector;
  /** Shows "Connect with MCP" first in the menu. On by default. */
  mcp?: boolean;
  /** The text of the button. Defaults to "Ask your AI". */
  label?: string;
  /** The assistants in the menu, in order. Defaults to each of `AGENT_PROVIDERS`. */
  providers?: readonly AgentProvider[];
  /** Sets the `--relevan-*` custom properties. Each value that is not set inherits from the host page. */
  theme?: RelevanTheme;
  /** Adds a "Powered by Relevan" mark to the menu. Off by default. */
  poweredBy?: boolean;
  /** Added to the root element, next to the `relevan-ask-agent` class. */
  className?: string;
  /** Added to the button, next to the `relevan-ask-agent__button` class. Use it to give the button a class of the host. */
  buttonClassName?: string;
}

/**
 * The session of the collector, or the session of the client without one. A
 * collector gives no session when the shopper declined or Global Privacy Control
 * is on, and then the agent search joins nothing.
 */
function defaultSessionId(collector: RelevanCollector | undefined): string | undefined {
  return collector === undefined ? readStoredSessionId() : collector.getIds().session_id;
}

/** The prompt for the assistants, built again only when one of its inputs changes. */
function useAgentPrompt(
  { apiBaseUrl, orgSlug, indexName }: PublicIndexLocation,
  question: string,
  siteName: string | undefined,
  sessionId: string | undefined,
): string {
  return useMemo(
    () =>
      buildAgentPrompt({
        apiBaseUrl,
        orgSlug,
        indexName,
        question,
        ...(siteName === undefined ? {} : { siteName }),
        ...(sessionId === undefined ? {} : { sessionId }),
      }),
    [apiBaseUrl, orgSlug, indexName, question, siteName, sessionId],
  );
}

/**
 * A button that opens a menu: "Connect with MCP", then the AI assistants. Each
 * assistant opens in a new tab with a prompt that points it at the keyless agent
 * routes of the index.
 */
export function AskYourAgent({
  question,
  siteName,
  sessionId,
  collector,
  mcp = true,
  label = "Ask your AI",
  providers,
  theme,
  poweredBy = false,
  className,
  buttonClassName,
  ...location
}: AskYourAgentProps) {
  const [open, setOpen] = useState(false);
  const menuId = useId();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const hasQuestion = question.trim().length > 0;
  const session = sessionId ?? (open ? defaultSessionId(collector) : undefined);
  const prompt = useAgentPrompt(location, question, siteName, session);
  const items = AGENT_PROVIDERS.filter(
    (provider) => providers === undefined || providers.includes(provider.id),
  );

  function close() {
    setOpen(false);
    buttonRef.current?.focus();
  }

  return (
    <div
      className={
        className === undefined
          ? RELEVAN_CLASS_NAMES.askAgent
          : `${RELEVAN_CLASS_NAMES.askAgent} ${className}`
      }
      style={themeStyle(theme)}
      onKeyDown={(event) => {
        if (event.key === "Escape" && open) {
          close();
        }
      }}
    >
      <style>{ASK_AGENT_CSS}</style>
      <button
        ref={buttonRef}
        className={
          buttonClassName === undefined
            ? RELEVAN_CLASS_NAMES.askAgentButton
            : `${RELEVAN_CLASS_NAMES.askAgentButton} ${buttonClassName}`
        }
        type="button"
        aria-expanded={open && hasQuestion}
        aria-controls={menuId}
        disabled={!hasQuestion}
        onClick={() => {
          setOpen((value) => !value);
        }}
      >
        {label}
      </button>
      {open && hasQuestion ? (
        <ul id={menuId} className={RELEVAN_CLASS_NAMES.askAgentMenu} aria-label={label}>
          {mcp ? <McpConnectItem {...location} /> : null}
          {items.map((provider) => (
            <li key={provider.id} className={RELEVAN_CLASS_NAMES.askAgentItem}>
              <a
                className={RELEVAN_CLASS_NAMES.askAgentLink}
                href={buildAgentLink(provider.id, prompt)}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => {
                  setOpen(false);
                }}
              >
                {provider.label}
              </a>
            </li>
          ))}
          {poweredBy ? (
            <li className={RELEVAN_CLASS_NAMES.askAgentItem}>
              <PoweredByRelevan />
            </li>
          ) : null}
        </ul>
      ) : null}
    </div>
  );
}
