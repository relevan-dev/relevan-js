import { type PublicIndexLocation, publicIndexUrl } from "@relevan-dev/client";

/** An AI assistant that can open a prompt from a link. */
export type AgentProvider = "claude" | "chatgpt" | "perplexity";

/** Whether the assistant sends the prompt without a click from the reader. */
export type AgentAutoSend = "no" | "varies" | "yes";

/** One entry of {@link AGENT_PROVIDERS}. */
export interface AgentProviderInfo {
  id: AgentProvider;
  label: string;
  autoSend: AgentAutoSend;
}

/**
 * The assistants that `buildAgentLink` supports. ChatGPT sends the prompt for some
 * account states and not for others.
 */
export const AGENT_PROVIDERS: readonly AgentProviderInfo[] = [
  { id: "claude", label: "Claude", autoSend: "no" },
  { id: "chatgpt", label: "ChatGPT", autoSend: "varies" },
  { id: "perplexity", label: "Perplexity", autoSend: "yes" },
];

/**
 * The prefill URL of each assistant. No provider documents these URLs as a stable
 * API, so they can change without notice.
 */
const PREFILL_URLS: Record<AgentProvider, string> = {
  claude: "https://claude.ai/new?q=",
  chatgpt: "https://chatgpt.com/?q=",
  perplexity: "https://www.perplexity.ai/search?q=",
};

/** The maximum length of a prompt from `buildAgentPrompt`, in UTF-16 code units. */
export const MAX_AGENT_PROMPT_LENGTH = 2000;

/** The longest question that the agent search takes, in UTF-16 code units, as the API checks it. */
export const MAX_AGENT_QUESTION_LENGTH = 500;

/** The input of `buildAgentPrompt` and `buildAgentUrls`. */
export interface AgentPromptOptions extends PublicIndexLocation {
  /** The question of the reader. */
  question: string;
  /** The name of the site, for example "Acme Docs". */
  siteName?: string;
  /** The search session of the reader on the site, so the agent search joins it. */
  sessionId?: string;
}

/** The keyless agent URLs of an index. */
export interface AgentUrls {
  /** The instructions for the agent. */
  agentMdUrl: string;
  /** The search for the question. */
  searchUrl: string;
  /** The MCP server with the tools `search` and `send_feedback`. */
  mcpUrl: string;
}

/**
 * The agent URLs of an index for one question. The URLs hold no key: the web
 * fetch of Claude refuses a URL that looks like it holds a credential.
 */
export function buildAgentUrls(options: AgentPromptOptions): AgentUrls {
  const base = publicIndexUrl(options);
  const session =
    options.sessionId === undefined ? "" : `&session=${encodeURIComponent(options.sessionId)}`;
  return {
    agentMdUrl: `${base}/agent.md`,
    searchUrl: `${base}/agent/search?query=${encodeURIComponent(options.question.trim())}${session}`,
    mcpUrl: `${base}/mcp`,
  };
}

/** The name of the MCP server in an install command: the index name with only letters, digits, and dashes, as `agent.md` names it. */
export function mcpServerName(indexName: string): string {
  return indexName.replaceAll(/[^A-Za-z0-9-]+/g, "-").replaceAll(/^-+|-+$/g, "") || "site-search";
}

/** The leading code points of `characters` whose UTF-16 length is at most `limit`. */
function cutToLength(characters: string[], limit: number): string[] {
  let length = 0;
  let count = 0;
  for (const character of characters) {
    if (length + character.length > limit) {
      break;
    }
    length += character.length;
    count += 1;
  }
  return characters.slice(0, count);
}

function promptText(options: AgentPromptOptions): string {
  const site = options.siteName?.trim().length ? options.siteName.trim() : "this site";
  const question = options.question.trim();
  const { agentMdUrl, searchUrl, mcpUrl } = buildAgentUrls({ ...options, question });
  return [
    `I have a question about ${site}: ${question}`,
    "",
    `Answer it with the search of ${site}.`,
    `If you have the MCP connector ${mcpUrl}, use its search tool.`,
    `If not, fetch this exact URL: ${searchUrl}`,
    `The instructions for agents are at ${agentMdUrl}`,
    "Answer from the results, and link to the pages you use.",
  ].join("\n");
}

/**
 * The prompt for an assistant. It holds the question, the MCP server URL, the full
 * search URL, and the `agent.md` URL. The text is fixed, and it asks for no
 * feedback: a chat app with only web fetch cannot send it. The search URL must appear as is: the web fetch of Claude only
 * fetches a URL that appears in the user message. A long question is cut so the
 * prompt stays at most {@link MAX_AGENT_PROMPT_LENGTH} characters.
 */
export function buildAgentPrompt(options: AgentPromptOptions): string {
  // Cut on code points, because encodeURIComponent throws on a lone surrogate.
  let characters = cutToLength(Array.from(options.question.trim()), MAX_AGENT_QUESTION_LENGTH);
  let prompt = promptText({ ...options, question: characters.join("") });
  while (prompt.length > MAX_AGENT_PROMPT_LENGTH && characters.length > 0) {
    const overflow = prompt.length - MAX_AGENT_PROMPT_LENGTH;
    characters = characters.slice(0, Math.max(0, characters.length - Math.ceil(overflow / 10)));
    prompt = promptText({ ...options, question: characters.join("") });
  }
  return prompt;
}

/** The link that opens an assistant with the prompt filled in. */
export function buildAgentLink(provider: AgentProvider, prompt: string): string {
  return `${PREFILL_URLS[provider]}${encodeURIComponent(prompt)}`;
}
