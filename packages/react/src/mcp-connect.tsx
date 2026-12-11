"use client";

import type { PublicIndexLocation } from "@relevan-dev/client";

import { useState } from "react";

import { buildAgentUrls, mcpServerName } from "./ask-your-agent.js";
import { CopyField } from "./copy-field.js";
import { RELEVAN_CLASS_NAMES } from "./theme.js";

const TEXT = {
  toggle: "Connect with MCP",
  intro: "Add this MCP server to your AI. It needs no sign-in and no key.",
  urlLabel: "MCP server URL",
  claude: "Claude: Customize, Connectors, Add custom connector, then paste the URL.",
  claudeCodeLabel: "Claude Code command",
  editors: "Cursor or VS Code: add an HTTP MCP server with the URL.",
  chatgpt: "ChatGPT: Plugins, Add custom MCP server. Business and Enterprise workspaces only.",
} as const;

/**
 * The "Connect with MCP" item of the `<AskYourAgent>` menu. It shows the MCP
 * server URL of the index and how to add it to each AI client.
 */
export function McpConnectItem(location: PublicIndexLocation) {
  const { mcpUrl } = buildAgentUrls({ ...location, question: "" });
  const [open, setOpen] = useState(false);
  return (
    <li className={RELEVAN_CLASS_NAMES.askAgentItem}>
      <button
        type="button"
        className={RELEVAN_CLASS_NAMES.askAgentLink}
        aria-expanded={open}
        onClick={() => {
          setOpen((value) => !value);
        }}
      >
        {TEXT.toggle}
      </button>
      {open ? (
        <div className={RELEVAN_CLASS_NAMES.askAgentMcp}>
          <span>{TEXT.intro}</span>
          <CopyField label={TEXT.urlLabel} value={mcpUrl} />
          <span>{TEXT.claude}</span>
          <CopyField
            label={TEXT.claudeCodeLabel}
            value={`claude mcp add --transport http ${mcpServerName(location.indexName)} ${mcpUrl}`}
          />
          <span>{TEXT.editors}</span>
          <span>{TEXT.chatgpt}</span>
        </div>
      ) : null}
    </li>
  );
}
