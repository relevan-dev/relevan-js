import { DocSearch } from "@docsearch/react";
import { relevanDocSearchProps } from "@relevan-dev/react";
import { useMemo } from "react";

import { client, location, missingConfig } from "./config.js";
import { HookResults } from "./hook-results.js";

/** The example page: the DocSearch adapter, a hook results list, and AskYourAgent. */
export function App() {
  const docSearchProps = useMemo(() => relevanDocSearchProps({ client }), []);
  return (
    <main>
      <h1>@relevan-dev/react example</h1>
      <p className="muted">
        {`API ${location.apiBaseUrl}, index ${location.orgSlug}/${location.indexName}`}
      </p>
      {missingConfig.length > 0 ? (
        <p role="alert">{`Set ${missingConfig.join(", ")} in the environment of the example command. See the README.`}</p>
      ) : null}
      <section>
        <h2>DocSearch adapter</h2>
        <DocSearch {...docSearchProps} />
      </section>
      <HookResults />
    </main>
  );
}
