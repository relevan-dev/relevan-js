import {
  AskYourAgent,
  buildAgentLink,
  buildAgentPrompt,
  DEFAULT_DEBOUNCE_MS,
  PoweredByRelevan,
} from "@relevan-dev/react";

// A Next.js App Router server component. It renders the client components of
// the package and calls the agent-link helpers on the server.
const location = {
  apiBaseUrl: "https://api.example.test",
  orgSlug: "acme",
  indexName: "docs",
};

export default function Page() {
  const link = buildAgentLink(
    "claude",
    buildAgentPrompt({ ...location, question: "rate limits", siteName: "Acme Docs" }),
  );
  return (
    <main>
      <a href={link}>Ask Claude about rate limits</a>
      <AskYourAgent {...location} question="rate limits" siteName="Acme Docs" />
      <PoweredByRelevan />
      <p>Search waits {DEFAULT_DEBOUNCE_MS * 2} ms after two keystrokes.</p>
    </main>
  );
}
