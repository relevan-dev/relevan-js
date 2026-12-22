import type { AskTurn } from "@relevan-dev/client/ask";

import { describe, expect, it, vi } from "vitest";
import { render } from "vitest-browser-react";

import { AskAnswer } from "./ask-answer.js";
import { agentPage } from "./ask-test-fixtures.js";

const turn: AskTurn = {
  text: "Install the gem [1].",
  citations: [agentPage],
  results: [],
  metadata: {},
  done: true,
};

function stayOnPage(event: MouseEvent) {
  event.preventDefault();
}

describe("AskAnswer", () => {
  it("renders an answer from the turn alone, with the default citation label", async () => {
    const screen = await render(<AskAnswer turn={turn} />);

    const citation = screen.getByRole("link", { name: "Source 1: Install the agent" });
    await expect.element(citation).toHaveAttribute("href", "https://docs.acme.test/agent");
    window.addEventListener("click", stayOnPage);
    try {
      await citation.click();
    } finally {
      window.removeEventListener("click", stayOnPage);
    }
  });

  it("calls onResultClick and citationLabel when they are passed", async () => {
    const onResultClick = vi.fn();
    const screen = await render(
      <AskAnswer
        turn={turn}
        onResultClick={onResultClick}
        citationLabel={(ref, title) => `Quelle ${String(ref)}: ${title}`}
      />,
    );

    const citation = screen.getByRole("link", { name: "Quelle 1: Install the agent" });
    window.addEventListener("click", stayOnPage);
    try {
      await citation.click();
    } finally {
      window.removeEventListener("click", stayOnPage);
    }
    expect(onResultClick).toHaveBeenCalledWith(agentPage);
  });
});
