import { Search } from "./search";

// oxlint-disable-next-line import/no-default-export -- Next.js loads a page from its default export
export default function Page() {
  return (
    <main>
      <h1>Products</h1>
      <Search />
    </main>
  );
}
