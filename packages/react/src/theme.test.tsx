import { DocSearch } from "@docsearch/react";
import { describe, expect, it } from "vitest";
import { render } from "vitest-browser-react";

import { AskYourAgent } from "./ask-your-agent-button.js";
import { createRelevanClient } from "./client.js";
import { relevanDocSearchProps } from "./docsearch.js";
import { ASK_AGENT_CSS, RELEVAN_CLASS_NAMES, type RelevanTheme, themeStyle } from "./theme.js";

const location = {
  apiBaseUrl: "https://api.example.test",
  orgSlug: "acme",
  indexName: "docs",
};

const HOST_STYLE = {
  fontFamily: "Georgia, serif",
  fontSize: "19px",
  color: "rgb(12, 34, 56)",
};

const HOST_THEME: RelevanTheme = {
  font: "italic 15px monospace",
  buttonBackground: "rgb(200, 10, 20)",
  buttonColor: "rgb(250, 250, 240)",
  borderColor: "rgb(1, 2, 3)",
  radius: "9px",
  menuBackground: "rgb(30, 30, 30)",
};

const ONLY_CLAUDE = ["claude"] as const;

function computed(element: Element) {
  return getComputedStyle(element);
}

describe("the branding of AskYourAgent", () => {
  it("takes the font and the color of the host page when no theme is set", async () => {
    const screen = await render(
      <div style={HOST_STYLE}>
        <AskYourAgent {...location} question="rate limits" />
      </div>,
    );
    const button = screen.getByRole("button", { name: "Ask your AI" });
    await button.click();
    const style = computed(button.element());
    const link = computed(screen.getByRole("link", { name: "Claude" }).element());

    expect(style.fontFamily).toBe("Georgia, serif");
    expect(style.fontSize).toBe("19px");
    expect(style.color).toBe("rgb(12, 34, 56)");
    expect(style.borderTopColor).toBe("rgb(12, 34, 56)");
    expect(style.backgroundColor).toBe("rgba(0, 0, 0, 0)");
    expect(link.fontFamily).toBe("Georgia, serif");
  });

  it("applies the theme through the --relevan-* custom properties", async () => {
    const screen = await render(
      <AskYourAgent {...location} question="rate limits" theme={HOST_THEME} />,
    );
    const button = screen.getByRole("button", { name: "Ask your AI" });
    await button.click();
    const style = computed(button.element());
    const menu = computed(screen.getByRole("list").element());

    expect(style.fontFamily).toBe("monospace");
    expect(style.fontStyle).toBe("italic");
    expect(style.backgroundColor).toBe("rgb(200, 10, 20)");
    expect(style.color).toBe("rgb(250, 250, 240)");
    expect(style.borderTopColor).toBe("rgb(1, 2, 3)");
    expect(style.borderTopLeftRadius).toBe("9px");
    expect(menu.backgroundColor).toBe("rgb(30, 30, 30)");
  });

  it("lets a host rule on the stable class names win over the base styles", async () => {
    const screen = await render(
      <>
        <style>{`.${RELEVAN_CLASS_NAMES.askAgentButton} { background: rgb(0, 128, 0); }`}</style>
        <AskYourAgent {...location} question="rate limits" />
      </>,
    );

    const button = screen.getByRole("button", { name: "Ask your AI" }).element();

    expect(button.classList).toContain(RELEVAN_CLASS_NAMES.askAgentButton);
    expect(computed(button).backgroundColor).toBe("rgb(0, 128, 0)");
  });

  it("keeps a host rule on all links out of the menu", async () => {
    const screen = await render(
      <div style={HOST_STYLE}>
        <style>{"a { color: rgb(0, 0, 255); font-family: Impact; }"}</style>
        <AskYourAgent {...location} question="q" theme={HOST_THEME} />
      </div>,
    );
    await screen.getByRole("button", { name: "Ask your AI" }).click();

    const link = computed(screen.getByRole("link", { name: "Claude" }).element());

    expect(link.color).toBe(computed(screen.getByRole("list").element()).color);
    expect(link.fontFamily).toBe("monospace");
  });

  it("adds a host class to the button", async () => {
    const screen = await render(
      <>
        <style>{".host-cta { background: rgb(255, 200, 0); }"}</style>
        <AskYourAgent {...location} question="q" buttonClassName="host-cta" />
      </>,
    );

    const button = screen.getByRole("button", { name: "Ask your AI" }).element();

    expect(computed(button).backgroundColor).toBe("rgb(255, 200, 0)");
  });

  it("adds the class names to each part", async () => {
    const screen = await render(
      <AskYourAgent
        {...location}
        question="q"
        className="host-ask"
        providers={ONLY_CLAUDE}
        mcp={false}
      />,
    );
    await screen.getByRole("button", { name: "Ask your AI" }).click();

    const rootElement = screen.container.querySelector(`.${RELEVAN_CLASS_NAMES.askAgent}`);
    expect(rootElement?.classList).toContain("host-ask");
    expect(screen.getByRole("list").element().classList).toContain(
      RELEVAN_CLASS_NAMES.askAgentMenu,
    );
    expect(screen.getByRole("listitem").element().classList).toContain(
      RELEVAN_CLASS_NAMES.askAgentItem,
    );
    expect(screen.getByRole("link").element().classList).toContain(
      RELEVAN_CLASS_NAMES.askAgentLink,
    );
  });

  it("shows the Powered by Relevan mark only when poweredBy is on", async () => {
    const off = await render(<AskYourAgent {...location} question="q" />);
    await off.getByRole("button", { name: "Ask your AI" }).click();
    await expect.element(off.getByRole("link", { name: "Claude" })).toBeVisible();
    expect(off.getByRole("link", { name: "Powered by Relevan" }).query()).toBeNull();
    await off.unmount();

    const on = await render(<AskYourAgent {...location} question="q" poweredBy />);
    await on.getByRole("button", { name: "Ask your AI" }).click();
    await expect
      .element(on.getByRole("link", { name: "Powered by Relevan" }))
      .toHaveAttribute("href", "https://relevan.dev");
  });
});

describe("the branding of the Relevan styles", () => {
  it("hard-codes no color and no font family", () => {
    expect(ASK_AGENT_CSS).not.toMatch(/#[\da-f]{3,8}\b|rgba?\(|hsla?\(|oklch\(/i);
    expect(ASK_AGENT_CSS).not.toMatch(/font-family/i);
    expect(ASK_AGENT_CSS).not.toMatch(
      /(?:^|[^-])(?:color|background):\s*(?!var\(|inherit|transparent)/i,
    );
  });

  it("sets no custom property for a theme value that is not set", () => {
    expect(themeStyle(undefined)).toEqual({});
    expect(themeStyle({ radius: "4px" })).toEqual({ "--relevan-radius": "4px" });
  });
});

describe("the branding of the DocSearch adapter", () => {
  const client = createRelevanClient({ ...location, publishableKey: "relevan_pub_test" });

  it("adds no footer mark by default and a Powered by Relevan mark with poweredBy", async () => {
    expect(relevanDocSearchProps({ client })).not.toHaveProperty("footerAction");

    const screen = await render(
      <DocSearch {...relevanDocSearchProps({ client, poweredBy: true })} />,
    );
    await screen.getByRole("button", { name: /search/i }).click();

    await expect.element(screen.getByRole("link", { name: "Powered by Relevan" })).toBeVisible();
  });
});
