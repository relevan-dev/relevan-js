import { AskYourAgent } from "../../src/ask-your-agent-button.js";
import { useRelevanSearch } from "../../src/use-relevan-search.js";
import { client, location } from "./config.js";

function textField(document: Record<string, unknown>, field: string): string | undefined {
  const value = document[field];
  return typeof value === "string" ? value : undefined;
}

/** A plain results list on top of useRelevanSearch, with the AskYourAgent button. */
export function HookResults() {
  const search = useRelevanSearch({ client, size: 10 });
  return (
    <section>
      <h2>useRelevanSearch</h2>
      <input
        type="search"
        aria-label="Search"
        placeholder="Search"
        value={search.query}
        onChange={(event) => {
          search.setQuery(event.target.value);
        }}
      />
      <AskYourAgent {...location} question={search.query} siteName="the example site" />
      {search.isLoading ? <p>Searching…</p> : null}
      {search.error ? <p role="alert">{search.error.message}</p> : null}
      <ol className="example-results">
        {search.results.map((hit, position) => (
          <li key={hit.id}>
            <a
              className="example-results__link"
              href={textField(hit.document, "url") ?? "#"}
              onClick={() => {
                search.trackClick(hit, position);
              }}
            >
              {textField(hit.document, "title") ?? hit.id}
            </a>
          </li>
        ))}
      </ol>
      {search.queryId ? <p className="muted">{`queryId: ${search.queryId}`}</p> : null}
    </section>
  );
}
