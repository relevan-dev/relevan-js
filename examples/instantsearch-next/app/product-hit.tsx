"use client";

import { Highlight } from "react-instantsearch";

import { buy } from "./actions";

export interface Product {
  objectID: string;
  title: string;
  __position: number;
}

/** A hit. A click on it is a click for Relevan, and "Buy" reports the conversion from the server. */
export function ProductHit({ hit }: { hit: Product }) {
  return (
    <article>
      <Highlight attribute="title" hit={hit} />
      <button type="button" onClick={async () => buy(hit.objectID)}>
        Buy
      </button>
    </article>
  );
}
