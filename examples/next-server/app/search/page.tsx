import { SearchResults } from "@relevan-dev/next";
import { search } from "@relevan-dev/next/server";
// A server component: the search runs on the server with the secret key, and
// the response carries the queryId that each result link reports on a click.
export default async function SearchPage({
  searchParams,
}: {
  // oxlint-disable-next-line eslint/id-length -- q is the usual name of the query parameter
  searchParams: Promise<{ q?: string }>;
}) {
  const params = await searchParams;
  const query = params.q?.trim() ?? "";
  if (query.length === 0) {
    return <p>Type a query on the home page.</p>;
  }
  const response = await search({ query, size: 10 });
  return (
    <main>
      <h1>Results for {query}</h1>
      <SearchResults response={response} snippetField="description" empty={<p>No results.</p>} />
    </main>
  );
}
