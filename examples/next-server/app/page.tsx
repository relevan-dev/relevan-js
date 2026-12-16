import { SearchBox } from "@relevan-dev/next";

// Suggestions as the reader types. Picking one reports the click. Enter with
// no pick goes to /search?q=..., which the server renders.
export default function Home() {
  return (
    <main>
      <h1>Search the docs</h1>
      <SearchBox placeholder="Search the docs" searchPath="/search" />
    </main>
  );
}
